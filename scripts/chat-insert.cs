using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Automation;

class ChatInsertHelper {
    delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);
    [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr hWndNewOwner);
    [DllImport("user32.dll")] static extern bool CloseClipboard();
    [DllImport("user32.dll")] static extern bool EmptyClipboard();
    [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint uFormat);
    [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint uFormat, IntPtr hMem);
    [DllImport("user32.dll")] static extern bool IsClipboardFormatAvailable(uint format);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT lpPoint);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint uFlags, UIntPtr dwBytes);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr hMem);
    [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr hMem);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [StructLayout(LayoutKind.Sequential)]
    struct POINT { public int X; public int Y; }

    [StructLayout(LayoutKind.Sequential)]
    struct INPUT {
        public uint type;
        public InputUnion U;
    }

    [StructLayout(LayoutKind.Explicit)]
    struct InputUnion {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct MOUSEINPUT {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct KEYBDINPUT {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    const uint WM_GETOBJECT = 0x003D;
    const uint CF_UNICODETEXT = 13;
    const uint GMEM_MOVEABLE = 0x0002;
    const uint INPUT_MOUSE = 0;
    const uint INPUT_KEYBOARD = 1;
    const uint KEYEVENTF_KEYUP = 0x0002;
    const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    const uint MOUSEEVENTF_LEFTUP = 0x0004;
    const ushort VK_RETURN = 0x0D;
    const ushort VK_CONTROL = 0x11;
    const ushort VK_V = 0x56;

    static string EscapeJson(string s) {
        if (s == null) return "";
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "\\r").Replace("\n", "\\n").Replace("\t", "\\t");
    }

    static void PrintJson(bool ok, string reason, string focusedBy, string composerName, int attempts) {
        Console.WriteLine(string.Format(
            "{{\"ok\":{0},\"reason\":\"{1}\",\"focusedBy\":\"{2}\",\"composerName\":\"{3}\",\"attempts\":{4}}}",
            ok ? "true" : "false",
            EscapeJson(reason),
            EscapeJson(focusedBy),
            EscapeJson(composerName),
            attempts
        ));
    }

    static string GetClipboardTextSafe() {
        for (int i = 0; i < 4; i++) {
            if (!OpenClipboard(IntPtr.Zero)) { Thread.Sleep(20); continue; }
            try {
                if (!IsClipboardFormatAvailable(CF_UNICODETEXT)) return null;
                IntPtr handle = GetClipboardData(CF_UNICODETEXT);
                if (handle == IntPtr.Zero) return null;
                IntPtr ptr = GlobalLock(handle);
                if (ptr == IntPtr.Zero) return null;
                try { return Marshal.PtrToStringUni(ptr); }
                finally { GlobalUnlock(handle); }
            } finally {
                CloseClipboard();
            }
        }
        return null;
    }

    static bool SetClipboardTextSafe(string text) {
        byte[] bytes = Encoding.Unicode.GetBytes(text + "\0");
        for (int i = 0; i < 6; i++) {
            if (!OpenClipboard(IntPtr.Zero)) { Thread.Sleep(25); continue; }
            try {
                EmptyClipboard();
                IntPtr hGlobal = GlobalAlloc(GMEM_MOVEABLE, (UIntPtr)bytes.Length);
                if (hGlobal == IntPtr.Zero) return false;
                IntPtr target = GlobalLock(hGlobal);
                if (target == IntPtr.Zero) return false;
                try { Marshal.Copy(bytes, 0, target, bytes.Length); }
                finally { GlobalUnlock(hGlobal); }
                return SetClipboardData(CF_UNICODETEXT, hGlobal) != IntPtr.Zero;
            } finally {
                CloseClipboard();
            }
        }
        return false;
    }

    static void WakeAccessibility(IntPtr hwnd) {
        IntPtr res;
        SendMessageTimeout(hwnd, WM_GETOBJECT, IntPtr.Zero, (IntPtr)(-25), 0x0002, 300, out res);
        SendMessageTimeout(hwnd, WM_GETOBJECT, IntPtr.Zero, (IntPtr)(-4), 0x0002, 300, out res);
        EnumChildWindows(hwnd, (child, lp) => {
            SendMessageTimeout(child, WM_GETOBJECT, IntPtr.Zero, (IntPtr)(-25), 0x0002, 300, out res);
            SendMessageTimeout(child, WM_GETOBJECT, IntPtr.Zero, (IntPtr)(-4), 0x0002, 300, out res);
            return true;
        }, IntPtr.Zero);
    }

    static List<IntPtr> FindOrcaWindows(int parentPid, out string diag) {
        var orcaPids = new HashSet<int>();
        if (parentPid > 0) orcaPids.Add(parentPid);
        try {
            foreach (var p in Process.GetProcesses()) {
                try {
                    if (p.ProcessName.IndexOf("orca", StringComparison.OrdinalIgnoreCase) >= 0) {
                        orcaPids.Add(p.Id);
                    }
                } catch {}
            }
        } catch {}

        var fg = GetForegroundWindow();
        var priority1 = new List<IntPtr>();
        var priority2 = new List<IntPtr>();
        var seen = new HashSet<IntPtr>();
        var chromeDebug = new List<string>();

        EnumWindows((hwnd, lp) => {
            if (!IsWindowVisible(hwnd) || seen.Contains(hwnd)) return true;
            var clsSb = new StringBuilder(128);
            GetClassName(hwnd, clsSb, 128);
            var cls = clsSb.ToString();
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            var titleSb = new StringBuilder(256);
            GetWindowText(hwnd, titleSb, 256);
            var title = titleSb.ToString();

            bool isChrome = cls == "Chrome_WidgetWin_1";
            bool isOrcaTitle = title.IndexOf("orca", StringComparison.OrdinalIgnoreCase) >= 0;
            bool isOrcaPid = orcaPids.Contains((int)pid);

            if (isChrome) {
                chromeDebug.Add(string.Format("{0}(pid={1},t={2})", hwnd, pid, title.Length > 20 ? title.Substring(0, 20) : title));
            }
            if (isChrome && hwnd == fg && (isOrcaPid || isOrcaTitle)) {
                priority1.Add(hwnd);
                seen.Add(hwnd);
            } else if ((isChrome && (isOrcaPid || isOrcaTitle)) || (isOrcaPid && title.Length > 0)) {
                priority2.Add(hwnd);
                seen.Add(hwnd);
            }
            return true;
        }, IntPtr.Zero);

        var list = new List<IntPtr>();
        list.AddRange(priority1);
        list.AddRange(priority2);
        diag = string.Format("ppid={0},orcaPids={1},fg={2},chrome=[{3}]",
            parentPid, orcaPids.Count, fg, string.Join(";", chromeDebug));
        return list;
    }

    static bool IsPluginInput(string cls) {
        if (string.IsNullOrEmpty(cls)) return false;
        return cls.IndexOf("pt-input", StringComparison.OrdinalIgnoreCase) >= 0
            || cls.IndexOf("pt-tag-search", StringComparison.OrdinalIgnoreCase) >= 0;
    }

    static AutomationElement ScanEdits(IntPtr hwnd, out string editSummary) {
        var win = AutomationElement.FromHandle(hwnd);
        var cond = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit);
        var edits = win.FindAll(TreeScope.Descendants, cond);
        var dbg = new List<string>();

        AutomationElement bestProseMirror = null;
        double bestProseScore = -1;
        AutomationElement bestFallback = null;
        double bestFallbackScore = -1;

        for (int i = 0; i < edits.Count; i++) {
            try {
                var el = edits[i];
                var c = el.Current;
                var r = c.BoundingRectangle;
                var cls = c.ClassName ?? "";
                dbg.Add(string.Format("{0}:{1:F0}x{2:F0}:cls={3}",
                    c.Name.Length > 10 ? c.Name.Substring(0, 10) : c.Name,
                    r.IsEmpty ? 0 : r.Width, r.IsEmpty ? 0 : r.Height,
                    cls.Length > 24 ? cls.Substring(0, 24) : cls));

                if (!c.IsEnabled || c.IsOffscreen || !c.IsKeyboardFocusable) continue;
                if (r.IsEmpty || r.Width < 80 || r.Height < 16) continue;
                if (IsPluginInput(cls)) continue;

                bool editable = true;
                object pat;
                if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat)) {
                    editable = !((ValuePattern)pat).Current.IsReadOnly;
                }
                if (!editable) continue;

                double area = r.Width * r.Height;
                bool isProse = cls.IndexOf("ProseMirror", StringComparison.OrdinalIgnoreCase) >= 0
                    || cls.IndexOf("tiptap", StringComparison.OrdinalIgnoreCase) >= 0;

                if (isProse) {
                    double score = area + (c.HasKeyboardFocus ? 1e9 : 0) + r.Top * 10;
                    if (score > bestProseScore) {
                        bestProseScore = score;
                        bestProseMirror = el;
                    }
                } else if (r.Width >= 240 && r.Height >= 36) {
                    double score = area + r.Top * 10;
                    if (score > bestFallbackScore) {
                        bestFallbackScore = score;
                        bestFallback = el;
                    }
                }
            } catch {}
        }

        editSummary = string.Format("edits({0})=[{1}]", edits.Count, string.Join("|", dbg));
        return bestProseMirror ?? bestFallback;
    }

    static AutomationElement FindComposerWithRetry(IntPtr hwnd, out string editSummary, out int attempts) {
        attempts = 1;
        // Fast path: 0ms wait if Chromium UIA is already warm
        var found = ScanEdits(hwnd, out editSummary);
        if (found != null) return found;

        // Progressive wake + retry for newly focused or cold Electron windows (~1.2s max)
        int[] delays = new int[] { 120, 220, 350, 500 };
        foreach (int delay in delays) {
            WakeAccessibility(hwnd);
            Thread.Sleep(delay);
            attempts++;
            found = ScanEdits(hwnd, out editSummary);
            if (found != null) return found;
        }
        return null;
    }

    static INPUT KeyInput(ushort vk, bool keyUp) {
        return new INPUT {
            type = INPUT_KEYBOARD,
            U = new InputUnion {
                ki = new KEYBDINPUT {
                    wVk = vk,
                    wScan = 0,
                    dwFlags = keyUp ? KEYEVENTF_KEYUP : 0,
                    time = 0,
                    dwExtraInfo = IntPtr.Zero
                }
            }
        };
    }

    static void SendCtrlV() {
        var inputs = new INPUT[] {
            KeyInput(VK_CONTROL, false),
            KeyInput(VK_V, false),
            KeyInput(VK_V, true),
            KeyInput(VK_CONTROL, true)
        };
        SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    static void SendEnter() {
        var inputs = new INPUT[] {
            KeyInput(VK_RETURN, false),
            KeyInput(VK_RETURN, true)
        };
        SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    static void ClickRectSafe(Rect r) {
        POINT oldPos;
        bool hasOld = GetCursorPos(out oldPos);
        int x = (int)(r.Left + Math.Min(r.Width - 24, Math.Max(24, r.Width * 0.5)));
        int y = (int)(r.Top + Math.Min(r.Height - 10, Math.Max(10, r.Height * 0.5)));
        SetCursorPos(x, y);
        Thread.Sleep(15);
        var clicks = new INPUT[] {
            new INPUT { type = INPUT_MOUSE, U = new InputUnion { mi = new MOUSEINPUT { dwFlags = MOUSEEVENTF_LEFTDOWN } } },
            new INPUT { type = INPUT_MOUSE, U = new InputUnion { mi = new MOUSEINPUT { dwFlags = MOUSEEVENTF_LEFTUP } } }
        };
        SendInput((uint)clicks.Length, clicks, Marshal.SizeOf(typeof(INPUT)));
        Thread.Sleep(25);
        if (hasOld) SetCursorPos(oldPos.X, oldPos.Y);
    }

    static int Main(string[] args) {
        try { SetProcessDPIAware(); } catch {}
        Console.OutputEncoding = Encoding.UTF8;
        bool dryFocusOnly = false;
        bool wakeOnly = false;
        bool submitAfterPaste = false;
        int parentPid = 0;
        for (int i = 0; i < args.Length; i++) {
            if (args[i] == "--check-focus") dryFocusOnly = true;
            else if (args[i] == "--wake-only") wakeOnly = true;
            else if (args[i] == "--submit") submitAfterPaste = true;
            else if (args[i] == "--ppid" && i + 1 < args.Length) int.TryParse(args[++i], out parentPid);
        }

        string diag;
        var windows = FindOrcaWindows(parentPid, out diag);
        if (windows.Count == 0) {
            PrintJson(false, "orca_window_not_found:" + diag, "", "", 0);
            return 1;
        }

        if (wakeOnly) {
            foreach (var hwnd in windows) WakeAccessibility(hwnd);
            PrintJson(true, "woke", "", "", 0);
            return 0;
        }

        string text = "";
        if (!dryFocusOnly) {
            using (var reader = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8)) {
                text = reader.ReadToEnd();
            }
            if (string.IsNullOrEmpty(text)) {
                PrintJson(false, "empty_text", "", "", 0);
                return 1;
            }
        }

        IntPtr targetHwnd = IntPtr.Zero;
        AutomationElement composer = null;
        string lastEdits = "";
        int totalAttempts = 0;
        foreach (var hwnd in windows) {
            string es;
            int att;
            composer = FindComposerWithRetry(hwnd, out es, out att);
            totalAttempts += att;
            lastEdits += "[" + hwnd + ":" + es + "]";
            if (composer != null) {
                targetHwnd = hwnd;
                break;
            }
        }

        if (composer == null) {
            PrintJson(false, "composer_not_found:" + diag + " " + lastEdits, "", "", totalAttempts);
            return 1;
        }

        string composerName = "";
        try { composerName = composer.Current.Name ?? ""; } catch {}

        if (GetForegroundWindow() != targetHwnd) {
            SetForegroundWindow(targetHwnd);
            Thread.Sleep(40);
        }

        string focusedBy = "uia";
        try { composer.SetFocus(); } catch {}
        Thread.Sleep(30);

        bool hasFocus = false;
        try { hasFocus = composer.Current.HasKeyboardFocus; } catch {}

        if (!hasFocus) {
            try {
                var r = composer.Current.BoundingRectangle;
                if (!r.IsEmpty && r.Width > 0 && r.Height > 0) {
                    ClickRectSafe(r);
                    focusedBy = "click";
                    Thread.Sleep(35);
                    hasFocus = composer.Current.HasKeyboardFocus;
                }
            } catch {}
        }

        if (dryFocusOnly) {
            PrintJson(hasFocus, hasFocus ? "focused" : "focus_failed", focusedBy, composerName, totalAttempts);
            return hasFocus ? 0 : 1;
        }

        if (!hasFocus) {
            PrintJson(false, "focus_failed", focusedBy, composerName, totalAttempts);
            return 1;
        }

        string prevText = GetClipboardTextSafe();
        if (!SetClipboardTextSafe(text)) {
            PrintJson(false, "clipboard_set_failed", focusedBy, composerName, totalAttempts);
            return 1;
        }

        Thread.Sleep(25);
        SendCtrlV();
        if (submitAfterPaste) {
            Thread.Sleep(70);
            SendEnter();
            Thread.Sleep(90);
        } else {
            Thread.Sleep(110);
        }

        if (prevText != null) {
            SetClipboardTextSafe(prevText);
        }

        PrintJson(true, submitAfterPaste ? "sent" : "ok", focusedBy, composerName, totalAttempts);
        return 0;
    }
}
