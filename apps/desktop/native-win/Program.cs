using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

namespace WinLockHelper;

internal static class Program
{
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const uint WM_QUIT = 0x0012;
    private const uint WM_APP_LOCK_KEYS = 0x8001;
    private const uint WM_APP_SET_VOLUME = 0x8002;
    private const uint WM_APP_SET_MUTE = 0x8003;
    private const uint WM_APP_GET_VOLUME = 0x8004;
    private const uint WM_APP_HIDE_TASKBAR = 0x8005;

    private const int SW_HIDE = 0;
    private const int SW_SHOW = 5;

    private const int VK_TAB = 0x09;
    private const int VK_ESCAPE = 0x1B;
    private const int VK_CONTROL = 0x11;
    private const int VK_LWIN = 0x5B;
    private const int VK_RWIN = 0x5C;
    private const int VK_VOLUME_MUTE = 0xAD;
    private const int VK_VOLUME_DOWN = 0xAE;
    private const int VK_VOLUME_UP = 0xAF;
    private const int LLKHF_ALTDOWN = 0x20;

    private static readonly object StdoutLock = new();
    private static IntPtr _hookId = IntPtr.Zero;
    private static LowLevelKeyboardProc? _hookCallback;
    private static uint _pumpThreadId;
    private static CoreAudioController? _audio;
    private static bool _taskbarHidden;

    [STAThread]
    private static int Main(string[] args)
    {
        Console.InputEncoding = Encoding.UTF8;
        Console.OutputEncoding = Encoding.UTF8;

        int? parentPid = ParseParentPid(args);

        _pumpThreadId = GetCurrentThreadId();
        _hookCallback = HookCallback;

        try
        {
            _audio = new CoreAudioController(OnExternalVolumeChanged);
        }
        catch (Exception ex)
        {
            Emit(new { @event = "error", message = $"CoreAudio init failed: {ex.Message}" });
        }

        // Start stdin command reader thread
        var stdinThread = new Thread(ReadStdinLoop)
        {
            IsBackground = true,
            Name = "StdinReader"
        };
        stdinThread.Start();

        // Start parent-process watchdog thread so hooks can never linger if Electron crashes
        if (parentPid.HasValue)
        {
            var watchdogThread = new Thread(() => WatchParentProcess(parentPid.Value))
            {
                IsBackground = true,
                Name = "ParentWatchdog"
            };
            watchdogThread.Start();
        }

        var initialVol = ReadVolumeSafe();
        Emit(new
        {
            @event = "ready",
            volumePercent = initialVol.VolumePercent,
            muted = initialVol.Muted,
            supported = initialVol.Supported
        });

        // Win32 message loop required for WH_KEYBOARD_LL and COM notifications
        while (GetMessage(out MSG msg, IntPtr.Zero, 0, 0) > 0)
        {
            switch (msg.message)
            {
                case WM_APP_LOCK_KEYS:
                    SetKeyboardLock(msg.wParam != IntPtr.Zero);
                    break;
                case WM_APP_GET_VOLUME:
                    EmitVolume();
                    break;
                case WM_APP_SET_VOLUME:
                    int pct = Math.Clamp((int)msg.wParam, 0, 100);
                    _audio?.SetVolumePercent(pct);
                    EmitVolume();
                    break;
                case WM_APP_SET_MUTE:
                    bool mute = msg.wParam != IntPtr.Zero;
                    _audio?.SetMuted(mute);
                    EmitVolume();
                    break;
                case WM_APP_HIDE_TASKBAR:
                    SetTaskbarHidden(msg.wParam != IntPtr.Zero);
                    break;
                default:
                    TranslateMessage(ref msg);
                    DispatchMessage(ref msg);
                    break;
            }
        }

        Cleanup();
        return 0;
    }

    private static int? ParseParentPid(string[] args)
    {
        for (int i = 0; i < args.Length - 1; i++)
        {
            if (args[i] == "--parent-pid" && int.TryParse(args[i + 1], out int pid))
            {
                return pid;
            }
        }
        return null;
    }

    private static void WatchParentProcess(int pid)
    {
        try
        {
            using var proc = Process.GetProcessById(pid);
            proc.WaitForExit();
        }
        catch
        {
            // Process already exited
        }
        RequestQuit();
    }

    private static void ReadStdinLoop()
    {
        try
        {
            string? line;
            while ((line = Console.In.ReadLine()) != null)
            {
                line = line.Trim();
                if (string.IsNullOrEmpty(line)) continue;
                HandleCommand(line);
            }
        }
        catch
        {
            // Stdin closed
        }
        finally
        {
            RequestQuit();
        }
    }

    private static void HandleCommand(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("cmd", out var cmdProp)) return;
            string? cmd = cmdProp.GetString();

            switch (cmd)
            {
                case "get_volume":
                    PostThreadMessage(_pumpThreadId, WM_APP_GET_VOLUME, IntPtr.Zero, IntPtr.Zero);
                    break;
                case "set_volume":
                    if (doc.RootElement.TryGetProperty("volumePercent", out var vProp) && vProp.TryGetInt32(out int v))
                    {
                        PostThreadMessage(_pumpThreadId, WM_APP_SET_VOLUME, (IntPtr)Math.Clamp(v, 0, 100), IntPtr.Zero);
                    }
                    break;
                case "set_mute":
                    if (doc.RootElement.TryGetProperty("muted", out var mProp))
                    {
                        bool muted = mProp.GetBoolean();
                        PostThreadMessage(_pumpThreadId, WM_APP_SET_MUTE, muted ? (IntPtr)1 : IntPtr.Zero, IntPtr.Zero);
                    }
                    break;
                case "lock_keys":
                    if (doc.RootElement.TryGetProperty("enabled", out var eProp))
                    {
                        bool enabled = eProp.GetBoolean();
                        PostThreadMessage(_pumpThreadId, WM_APP_LOCK_KEYS, enabled ? (IntPtr)1 : IntPtr.Zero, IntPtr.Zero);
                    }
                    break;
                case "hide_taskbar":
                    if (doc.RootElement.TryGetProperty("hidden", out var hProp))
                    {
                        bool hidden = hProp.GetBoolean();
                        PostThreadMessage(_pumpThreadId, WM_APP_HIDE_TASKBAR, hidden ? (IntPtr)1 : IntPtr.Zero, IntPtr.Zero);
                    }
                    break;
                case "lock_workstation":
                    LockWorkStation();
                    Emit(new { @event = "action", action = "lock_workstation", ok = true });
                    break;
                case "sleep_system":
                    bool sleepOk = SetSuspendState(false, false, false);
                    Emit(new { @event = "action", action = "sleep_system", ok = sleepOk });
                    break;
                case "hibernate_system":
                    bool hibOk = SetSuspendState(true, false, false);
                    Emit(new { @event = "action", action = "hibernate_system", ok = hibOk });
                    break;
                case "shutdown_system":
                    try
                    {
                        Process.Start(new ProcessStartInfo
                        {
                            FileName = "shutdown.exe",
                            Arguments = "/s /t 0",
                            CreateNoWindow = true,
                            UseShellExecute = false
                        });
                        Emit(new { @event = "action", action = "shutdown_system", ok = true });
                    }
                    catch (Exception ex)
                    {
                        Emit(new { @event = "error", message = $"Shutdown failed: {ex.Message}" });
                        Emit(new { @event = "action", action = "shutdown_system", ok = false });
                    }
                    break;
                case "quit":
                    RequestQuit();
                    break;
            }
        }
        catch (Exception ex)
        {
            Emit(new { @event = "error", message = $"Command error: {ex.Message}" });
        }
    }

    private static void RequestQuit()
    {
        if (_pumpThreadId != 0)
        {
            PostThreadMessage(_pumpThreadId, WM_QUIT, IntPtr.Zero, IntPtr.Zero);
        }
    }

    private static void SetKeyboardLock(bool enabled)
    {
        if (enabled)
        {
            if (_hookId == IntPtr.Zero && _hookCallback != null)
            {
                using var curProcess = Process.GetCurrentProcess();
                using var curModule = curProcess.MainModule;
                IntPtr modHandle = curModule != null ? GetModuleHandle(curModule.ModuleName) : IntPtr.Zero;
                _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, _hookCallback, modHandle, 0);
            }
            Emit(new { @event = "keys_locked", enabled = _hookId != IntPtr.Zero });
        }
        else
        {
            if (_hookId != IntPtr.Zero)
            {
                UnhookWindowsHookEx(_hookId);
                _hookId = IntPtr.Zero;
            }
            Emit(new { @event = "keys_locked", enabled = false });
        }
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            int msg = wParam.ToInt32();
            var kb = Marshal.PtrToStructure<KBDLLHOOKSTRUCT>(lParam);
            int vk = (int)kb.vkCode;

            // Explicitly allow hardware/keyboard media volume keys
            if (vk == VK_VOLUME_MUTE || vk == VK_VOLUME_DOWN || vk == VK_VOLUME_UP)
            {
                return CallNextHookEx(_hookId, nCode, wParam, lParam);
            }

            bool altDown = (kb.flags & LLKHF_ALTDOWN) != 0;
            bool ctrlDown = (GetAsyncKeyState(VK_CONTROL) & 0x8000) != 0;

            bool shouldBlock =
                vk == VK_LWIN ||
                vk == VK_RWIN ||
                (altDown && vk == VK_TAB) ||
                (altDown && vk == VK_ESCAPE) ||
                (ctrlDown && vk == VK_ESCAPE);

            if (shouldBlock && (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN || vk == VK_LWIN || vk == VK_RWIN))
            {
                return (IntPtr)1;
            }
        }
        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private static void OnExternalVolumeChanged(int volumePercent, bool muted)
    {
        Emit(new
        {
            @event = "volume",
            volumePercent,
            muted,
            supported = true
        });
    }

    private static (int VolumePercent, bool Muted, bool Supported) ReadVolumeSafe()
    {
        if (_audio == null || !_audio.IsAvailable)
        {
            return (0, false, false);
        }
        return (_audio.GetVolumePercent(), _audio.GetMuted(), true);
    }

    private static void EmitVolume()
    {
        var v = ReadVolumeSafe();
        Emit(new
        {
            @event = "volume",
            volumePercent = v.VolumePercent,
            muted = v.Muted,
            supported = v.Supported
        });
    }

    private static void Emit(object payload)
    {
        string line = JsonSerializer.Serialize(payload);
        lock (StdoutLock)
        {
            Console.Out.WriteLine(line);
            Console.Out.Flush();
        }
    }

    private static void SetTaskbarHidden(bool hidden)
    {
        int cmd = hidden ? SW_HIDE : SW_SHOW;
        IntPtr primaryTray = FindWindow("Shell_TrayWnd", null);
        if (primaryTray != IntPtr.Zero)
        {
            ShowWindow(primaryTray, cmd);
        }

        // Also hide/show secondary monitor taskbars on Windows 10/11
        IntPtr secTray = IntPtr.Zero;
        while ((secTray = FindWindowEx(IntPtr.Zero, secTray, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero)
        {
            ShowWindow(secTray, cmd);
        }

        _taskbarHidden = hidden;
        Emit(new { @event = "taskbar_hidden", hidden });
    }

    private static void Cleanup()
    {
        if (_hookId != IntPtr.Zero)
        {
            UnhookWindowsHookEx(_hookId);
            _hookId = IntPtr.Zero;
        }
        if (_taskbarHidden)
        {
            SetTaskbarHidden(false);
        }
        _audio?.Dispose();
        _audio = null;
    }

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT
    {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG
    {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string? lpModuleName);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll")]
    private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool PostThreadMessage(uint idThread, uint msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr FindWindow(string lpClassName, string? lpWindowName);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr FindWindowEx(IntPtr hWndParent, IntPtr hWndChildAfter, string lpszClass, string? lpszWindow);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool LockWorkStation();

    [DllImport("powrprof.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetSuspendState(bool hibernate, bool forceCritical, bool disableWakeEvent);
}

internal sealed class CoreAudioController : IDisposable
{
    private const int eRender = 0;
    private const int eMultimedia = 1;
    private const int CLSCTX_ALL = 23;

    private IMMDeviceEnumerator? _enumerator;
    private IMMDevice? _device;
    private IAudioEndpointVolume? _endpointVolume;
    private VolumeCallback? _callback;

    public bool IsAvailable => _endpointVolume != null;

    public CoreAudioController(Action<int, bool> onChanged)
    {
        var enumeratorType = Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"));
        if (enumeratorType == null) return;

        _enumerator = (IMMDeviceEnumerator?)Activator.CreateInstance(enumeratorType);
        if (_enumerator == null) return;

        int hr = _enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia, out _device);
        if (hr != 0 || _device == null) return;

        Guid iid = typeof(IAudioEndpointVolume).GUID;
        hr = _device.Activate(ref iid, CLSCTX_ALL, IntPtr.Zero, out object? obj);
        if (hr != 0 || obj == null) return;

        _endpointVolume = (IAudioEndpointVolume)obj;
        _callback = new VolumeCallback(onChanged);
        _endpointVolume.RegisterControlChangeNotify(_callback);
    }

    public int GetVolumePercent()
    {
        if (_endpointVolume == null) return 0;
        _endpointVolume.GetMasterVolumeLevelScalar(out float level);
        return Math.Clamp((int)Math.Round(level * 100f), 0, 100);
    }

    public bool GetMuted()
    {
        if (_endpointVolume == null) return false;
        _endpointVolume.GetMute(out bool muted);
        return muted;
    }

    public void SetVolumePercent(int percent)
    {
        if (_endpointVolume == null) return;
        float scalar = Math.Clamp(percent, 0, 100) / 100f;
        Guid ctx = Guid.Empty;
        _endpointVolume.SetMasterVolumeLevelScalar(scalar, ref ctx);
    }

    public void SetMuted(bool muted)
    {
        if (_endpointVolume == null) return;
        Guid ctx = Guid.Empty;
        _endpointVolume.SetMute(muted, ref ctx);
    }

    public void Dispose()
    {
        if (_endpointVolume != null && _callback != null)
        {
            try { _endpointVolume.UnregisterControlChangeNotify(_callback); } catch { }
        }
        if (_endpointVolume != null) Marshal.ReleaseComObject(_endpointVolume);
        if (_device != null) Marshal.ReleaseComObject(_device);
        if (_enumerator != null) Marshal.ReleaseComObject(_enumerator);
        _endpointVolume = null;
        _device = null;
        _enumerator = null;
        _callback = null;
    }

    private sealed class VolumeCallback(Action<int, bool> onChanged) : IAudioEndpointVolumeCallback
    {
        public int OnNotify(IntPtr pNotifyData)
        {
            if (pNotifyData != IntPtr.Zero)
            {
                var data = Marshal.PtrToStructure<AUDIO_VOLUME_NOTIFICATION_DATA>(pNotifyData);
                int pct = Math.Clamp((int)Math.Round(data.fMasterVolume * 100f), 0, 100);
                onChanged(pct, data.bMuted != 0);
            }
            return 0;
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct AUDIO_VOLUME_NOTIFICATION_DATA
    {
        public Guid guidEventContext;
        public int bMuted;
        public float fMasterVolume;
        public uint nChannels;
    }

    [ComImport]
    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        [PreserveSig]
        int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);

        [PreserveSig]
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [ComImport]
    [Guid("D666063F-1587-4E43-81F1-B948E807363F")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig]
        int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object? ppInterface);
    }

    [ComImport]
    [Guid("657804FA-D6AD-4496-8A60-352752AF4F89")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolumeCallback
    {
        [PreserveSig]
        int OnNotify(IntPtr pNotifyData);
    }

    [ComImport]
    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolume
    {
        [PreserveSig]
        int RegisterControlChangeNotify(IAudioEndpointVolumeCallback pNotify);

        [PreserveSig]
        int UnregisterControlChangeNotify(IAudioEndpointVolumeCallback pNotify);

        [PreserveSig]
        int GetChannelCount(out uint pnChannelCount);

        [PreserveSig]
        int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);

        [PreserveSig]
        int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);

        [PreserveSig]
        int GetMasterVolumeLevel(out float pfLevelDB);

        [PreserveSig]
        int GetMasterVolumeLevelScalar(out float pfLevel);

        [PreserveSig]
        int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);

        [PreserveSig]
        int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);

        [PreserveSig]
        int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);

        [PreserveSig]
        int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);

        [PreserveSig]
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);

        [PreserveSig]
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
    }
}
