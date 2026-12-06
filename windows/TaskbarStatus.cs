using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

// Explorer copies each overlay icon. Reconnect when Explorer creates a new taskbar button.
internal sealed class TaskbarStatus : IDisposable
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll")]
    private static extern bool DestroyIcon(IntPtr icon);

    internal static readonly int ButtonCreated = RegisterWindowMessage("TaskbarButtonCreated");
    internal readonly Icon Waiting = CreateBadge(true);
    internal readonly Icon Done = CreateBadge(false);
    private ITaskbarList3 taskbar;

    internal void Connect()
    {
        Disconnect();
        try
        {
            taskbar = (ITaskbarList3)new TaskbarList();
            taskbar.HrInit();
        }
        catch (COMException error) { Trace.WriteLine(error.Message); Disconnect(); }
    }

    internal void SetOverlay(IntPtr window, Icon badge, string description)
    {
        if (taskbar == null) return;
        try { taskbar.SetOverlayIcon(window, badge?.Handle ?? IntPtr.Zero, description); }
        catch (COMException error) { Trace.WriteLine(error.Message); }
    }

    internal void Disconnect()
    {
        if (taskbar == null) return;
        Marshal.ReleaseComObject(taskbar);
        taskbar = null;
    }

    private static Icon CreateBadge(bool waiting)
    {
        using (var bitmap = new Bitmap(32, 32))
        using (var g = Graphics.FromImage(bitmap))
        using (var background = new SolidBrush(waiting ? Color.FromArgb(204, 50, 68) : Color.FromArgb(23, 126, 75)))
        using (var stroke = new Pen(Color.White, 3.5f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round })
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.FillEllipse(Brushes.White, 0.5f, 0.5f, 31, 31);
            g.FillEllipse(background, 2, 2, 28, 28);
            if (waiting)
            {
                g.DrawLine(stroke, 16, 8, 16, 17);
                g.FillEllipse(Brushes.White, 14, 21, 4, 4);
            }
            else g.DrawLines(stroke, new[] { new Point(8, 16), new Point(14, 22), new Point(24, 10) });

            var handle = bitmap.GetHicon();
            try { using (var borrowed = Icon.FromHandle(handle)) return (Icon)borrowed.Clone(); }
            finally { DestroyIcon(handle); }
        }
    }

    public void Dispose()
    {
        Disconnect();
        Waiting.Dispose();
        Done.Dispose();
    }

    [ComImport, Guid("56FDF344-FD6D-11D0-958A-006097C9A090")]
    private class TaskbarList { }

    // The inherited ITaskbarList/2 members precede the ITaskbarList3 members in the COM vtable.
    [ComImport, Guid("EA1AFB91-9E28-4B86-90E9-9E9F8A5EEFAF"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ITaskbarList3
    {
        void HrInit();
        void AddTab(IntPtr window);
        void DeleteTab(IntPtr window);
        void ActivateTab(IntPtr window);
        void SetActiveAlt(IntPtr window);
        void MarkFullscreenWindow(IntPtr window, [MarshalAs(UnmanagedType.Bool)] bool fullscreen);
        void SetProgressValue(IntPtr window, ulong completed, ulong total);
        void SetProgressState(IntPtr window, uint state);
        void RegisterTab(IntPtr tab, IntPtr owner);
        void UnregisterTab(IntPtr tab);
        void SetTabOrder(IntPtr tab, IntPtr before);
        void SetTabActive(IntPtr tab, IntPtr owner, uint reserved);
        void ThumbBarAddButtons(IntPtr window, uint count, IntPtr buttons);
        void ThumbBarUpdateButtons(IntPtr window, uint count, IntPtr buttons);
        void ThumbBarSetImageList(IntPtr window, IntPtr imageList);
        void SetOverlayIcon(IntPtr window, IntPtr icon, [MarshalAs(UnmanagedType.LPWStr)] string description);
    }
}
