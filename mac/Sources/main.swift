// officepals for Mac: a menu-bar app around the officepals web office.
//
// It runs the office server with the Node.js bundled in the app, shows the
// office in a borderless always-on-top mini window and a regular window, and
// puts how many agents are waiting on you in the menu bar. The page talks to
// it through the "officepals" message handler (waiting count, chimes,
// notifications). Built with swiftc by mac/build.sh; no Xcode project.
import AppKit
import UserNotifications
import WebKit

let PORT = 4747
let OFFICE = "http://127.0.0.1:\(PORT)/"
/// Sent by a second copy that was opened: the running one shows its mini window.
let SHOW_NOTE = Notification.Name("io.github.guluguludog0-commits.officepals.show")

// MARK: - Strings (Chinese when the system prefers it)

let ZH = (Locale.preferredLanguages.first ?? "").hasPrefix("zh")
func t(_ en: String, _ zh: String) -> String { ZH ? zh : en }

// MARK: - The mini window: borderless, rounded, floating

final class MiniPanel: NSPanel {
  init(frame: NSRect) {
    super.init(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel, .resizable, .fullSizeContentView],
               backing: .buffered, defer: false)
    isFloatingPanel = true
    level = .floating
    collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    hidesOnDeactivate = false
    isOpaque = false
    backgroundColor = .clear
    hasShadow = true
    minSize = NSSize(width: 280, height: 200)
  }
  override var canBecomeKey: Bool { true }
}

/// Drag anywhere on it to move the window (a strip along the top).
final class DragStrip: NSView {
  override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
  override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
}

/// Drag to resize the window from its bottom-right corner.
final class ResizeGrip: NSView {
  private var start: NSPoint = .zero
  private var startFrame: NSRect = .zero
  override func mouseDown(with event: NSEvent) {
    start = NSEvent.mouseLocation
    startFrame = window?.frame ?? .zero
  }
  override func mouseDragged(with event: NSEvent) {
    guard let w = window else { return }
    let p = NSEvent.mouseLocation
    let width = max(w.minSize.width, startFrame.width + (p.x - start.x))
    let height = max(w.minSize.height, startFrame.height - (p.y - start.y))
    w.setFrame(NSRect(x: startFrame.minX, y: startFrame.maxY - height, width: width, height: height), display: true)
  }
  override func resetCursorRects() { addCursorRect(bounds, cursor: .crosshair) }
  override func draw(_ dirtyRect: NSRect) {
    NSColor.white.withAlphaComponent(0.55).setStroke()
    let path = NSBezierPath()
    for i in 0..<3 {
      let o = CGFloat(i) * 4 + 4
      path.move(to: NSPoint(x: bounds.maxX - o, y: 3))
      path.line(to: NSPoint(x: bounds.maxX - 3, y: o))
    }
    path.lineWidth = 1.2
    path.stroke()
  }
}

/// The mini window's content: the office (the page goes in `holder`), a drag
/// strip, and two light buttons (open the full office, hide) that brighten
/// when the pointer is over it.
final class MiniContent: NSView {
  let holder = NSView()
  private let buttons = NSStackView()
  init(onExpand: @escaping () -> Void, onHide: @escaping () -> Void) {
    super.init(frame: .zero)
    wantsLayer = true
    layer?.cornerRadius = 14
    layer?.masksToBounds = true
    holder.translatesAutoresizingMaskIntoConstraints = false
    addSubview(holder)

    let strip = DragStrip()
    strip.translatesAutoresizingMaskIntoConstraints = false
    addSubview(strip)

    buttons.orientation = .horizontal
    buttons.spacing = 6
    buttons.translatesAutoresizingMaskIntoConstraints = false
    buttons.addArrangedSubview(Self.button("arrow.up.left.and.arrow.down.right", t("Open the office", "打开办公室"), onExpand))
    buttons.addArrangedSubview(Self.button("xmark", t("Hide (the menu bar icon brings it back)", "隐藏（点菜单栏图标可以再打开）"), onHide))
    buttons.alphaValue = 0.35
    addSubview(buttons)

    let grip = ResizeGrip()
    grip.translatesAutoresizingMaskIntoConstraints = false
    addSubview(grip)

    NSLayoutConstraint.activate([
      holder.leadingAnchor.constraint(equalTo: leadingAnchor), holder.trailingAnchor.constraint(equalTo: trailingAnchor),
      holder.topAnchor.constraint(equalTo: topAnchor), holder.bottomAnchor.constraint(equalTo: bottomAnchor),
      strip.leadingAnchor.constraint(equalTo: leadingAnchor), strip.trailingAnchor.constraint(equalTo: buttons.leadingAnchor, constant: -6),
      strip.topAnchor.constraint(equalTo: topAnchor), strip.heightAnchor.constraint(equalToConstant: 26),
      buttons.topAnchor.constraint(equalTo: topAnchor, constant: 6), buttons.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -8),
      grip.trailingAnchor.constraint(equalTo: trailingAnchor), grip.bottomAnchor.constraint(equalTo: bottomAnchor),
      grip.widthAnchor.constraint(equalToConstant: 16), grip.heightAnchor.constraint(equalToConstant: 16),
    ])
  }
  required init?(coder: NSCoder) { fatalError() }

  static func button(_ symbol: String, _ tip: String, _ action: @escaping () -> Void) -> NSButton {
    let b = ClosureButton(action: action)
    b.image = NSImage(systemSymbolName: symbol, accessibilityDescription: tip)?.withSymbolConfiguration(.init(pointSize: 10, weight: .semibold))
    b.isBordered = false
    b.contentTintColor = NSColor(white: 0.32, alpha: 1)
    b.toolTip = tip
    b.wantsLayer = true
    b.layer?.cornerRadius = 10
    b.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.75).cgColor
    b.translatesAutoresizingMaskIntoConstraints = false
    NSLayoutConstraint.activate([b.widthAnchor.constraint(equalToConstant: 20), b.heightAnchor.constraint(equalToConstant: 20)])
    return b
  }

  override func updateTrackingAreas() {
    trackingAreas.forEach(removeTrackingArea)
    addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect], owner: self))
  }
  override func mouseEntered(with event: NSEvent) { buttons.animator().alphaValue = 1 }
  override func mouseExited(with event: NSEvent) { buttons.animator().alphaValue = 0.35 }
}

final class ClosureButton: NSButton {
  private let run: () -> Void
  init(action: @escaping () -> Void) {
    run = action
    super.init(frame: .zero)
    target = self
    self.action = #selector(fire)
  }
  required init?(coder: NSCoder) { fatalError() }
  @objc private func fire() { run() }
}

// MARK: - The app

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate,
  NSWindowDelegate, UNUserNotificationCenterDelegate {
  private var statusItem: NSStatusItem!
  private var server: Process?
  private var quitting = false
  private var mini: MiniPanel?
  private var miniContent: MiniContent?
  private var office: NSWindow?
  /// The office page. There is one, and it moves between the mini window and
  /// the full office, so both always show the same office (two pages would
  /// each run their own: who is having coffee, who dozes off).
  /// It speaks for the office (?owner: menu bar count, chimes, notifications).
  private lazy var web: WKWebView = makeWeb(query: "?app&owner&mini")
  private var miniMode = true
  private var waiting = 0

  private let resources = Bundle.main.resourceURL!
  private var node: String { resources.appendingPathComponent("node").path }
  private var cli: String { resources.appendingPathComponent("app/bin/officepals.mjs").path }
  private let home = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".officepals")

  func applicationDidFinishLaunching(_ notification: Notification) {
    // One at a time: opened again (from anywhere), the running one shows its window.
    let mine = NSRunningApplication.current
    if NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "")
      .contains(where: { $0 != mine }) {
      DistributedNotificationCenter.default().postNotificationName(SHOW_NOTE, object: nil, userInfo: nil, deliverImmediately: true)
      NSApp.terminate(nil)
      return
    }
    DistributedNotificationCenter.default().addObserver(forName: SHOW_NOTE, object: nil, queue: .main) { [weak self] _ in
      self?.showCurrent()
    }
    UNUserNotificationCenter.current().delegate = self
    setUpMenuBar()
    askAboutHooksOnce()
    startServer()
    waitForOffice { [weak self] in self?.showMini() }
  }

  func applicationWillTerminate(_ notification: Notification) {
    quitting = true
    if let s = server, s.isRunning {
      s.terminate() // SIGTERM: the office saves its stats and stops
      s.waitUntilExit()
    }
  }

  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
    showCurrent()
    return true
  }

  // MARK: The office server

  /// Run the office with the bundled Node, unless one is already running
  /// (say, `npx officepals` in a terminal): then just use that one.
  private func startServer() {
    officeIsUp { [weak self] up in
      guard let self, !up else { return }
      let p = Process()
      p.executableURL = URL(fileURLWithPath: self.node)
      p.arguments = [self.cli, "start", "--no-open"]
      var env = ProcessInfo.processInfo.environment
      env["OFFICEPALS_PARENT_PID"] = String(ProcessInfo.processInfo.processIdentifier)
      p.environment = env
      try? FileManager.default.createDirectory(at: self.home, withIntermediateDirectories: true)
      let logURL = self.home.appendingPathComponent("app.log")
      FileManager.default.createFile(atPath: logURL.path, contents: nil)
      if let log = try? FileHandle(forWritingTo: logURL) {
        p.standardOutput = log
        p.standardError = log
      }
      p.terminationHandler = { [weak self] _ in
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
          guard let self, !self.quitting else { return }
          self.startServer() // it stopped on its own: bring it back
        }
      }
      do {
        try p.run()
        self.server = p
      } catch {
        self.fail(t("Couldn't start the office: \(error.localizedDescription)", "办公室没能启动：\(error.localizedDescription)"))
      }
    }
  }

  private func officeIsUp(_ done: @escaping (Bool) -> Void) {
    var req = URLRequest(url: URL(string: OFFICE)!)
    req.timeoutInterval = 1
    URLSession.shared.dataTask(with: req) { _, res, _ in
      let ok = (res as? HTTPURLResponse)?.statusCode == 200
      DispatchQueue.main.async { done(ok) }
    }.resume()
  }

  private func waitForOffice(tries: Int = 60, _ ready: @escaping () -> Void) {
    officeIsUp { [weak self] up in
      if up { return ready() }
      guard tries > 0 else {
        self?.fail(t("The office didn't start. See ~/.officepals/app.log", "办公室没有启动成功，详情见 ~/.officepals/app.log"))
        return
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self?.waitForOffice(tries: tries - 1, ready) }
    }
  }

  /// Run the officepals CLI with the bundled Node (install, uninstall, status).
  @discardableResult
  private func runCLI(_ args: [String]) -> (ok: Bool, output: String) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: node)
    p.arguments = [cli] + args
    let pipe = Pipe()
    p.standardOutput = pipe
    p.standardError = pipe
    do { try p.run() } catch { return (false, error.localizedDescription) }
    p.waitUntilExit()
    let out = String(data: pipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
    return (p.terminationStatus == 0, out.trimmingCharacters(in: .whitespacesAndNewlines))
  }

  // MARK: Hooks: asked once, then from the menu

  private func askAboutHooksOnce() {
    let key = "askedAboutHooks"
    guard !UserDefaults.standard.bool(forKey: key) else { return }
    UserDefaults.standard.set(true, forKey: key)
    if runCLI(["status"]).output.contains("✓") { return } // already set up (from the CLI)
    let a = NSAlert()
    a.messageText = t("Let officepals see your agents?", "让 officepals 看到你的 Agent？")
    a.informativeText = t(
      "It adds hooks to Claude Code (~/.claude/settings.json) and, if you use it, Codex (~/.codex/hooks.json). Your settings are kept and backed up. Events stay on this Mac and carry only ids, tool names and short labels — never prompts, code or commands. Codex asks you to trust new hooks once (Settings → Hooks). You can remove them any time from the menu bar.",
      "需要在 Claude Code（~/.claude/settings.json）里加几条 hooks；如果你用 Codex，也会加到 ~/.codex/hooks.json。你原有的配置会保留并备份。所有数据只在这台 Mac 上，只有会话 id、工具名和简短标签，不含提示词、代码和命令。Codex 会要求你信任一次新 hooks（设置 → Hooks）。随时可以在菜单栏里卸载。")
    a.addButton(withTitle: t("Add the hooks", "添加 hooks"))
    a.addButton(withTitle: t("Not now", "以后再说"))
    NSApp.activate(ignoringOtherApps: true)
    if a.runModal() == .alertFirstButtonReturn { installHooks() }
  }

  @objc private func installHooks() {
    let r = runCLI(["install"])
    if !r.ok { fail(r.output) }
  }

  @objc private func uninstallHooks() {
    let a = NSAlert()
    a.messageText = t("Remove officepals' hooks?", "卸载 officepals 的 hooks？")
    a.informativeText = t("Your agents won't show up in the office until you add them again.", "卸载后 Agent 不会再出现在办公室里，之后可以随时重新添加。")
    a.addButton(withTitle: t("Remove", "卸载"))
    a.addButton(withTitle: t("Cancel", "取消"))
    NSApp.activate(ignoringOtherApps: true)
    guard a.runModal() == .alertFirstButtonReturn else { return }
    let r = runCLI(["uninstall"])
    if !r.ok { fail(r.output) }
  }

  // MARK: Windows

  private func makeWeb(query: String) -> WKWebView {
    let cfg = WKWebViewConfiguration()
    cfg.userContentController.add(self, name: "officepals")
    cfg.mediaTypesRequiringUserActionForPlayback = []
    let web = WKWebView(frame: .zero, configuration: cfg)
    web.navigationDelegate = self
    web.setValue(false, forKey: "drawsBackground")
    if #available(macOS 13.3, *) { web.isInspectable = true }
    web.load(URLRequest(url: URL(string: OFFICE + query)!))
    return web
  }

  @objc func showMini() {
    if mini == nil {
      let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
      let frame = NSRect(x: screen.maxX - 480, y: screen.minY + 24, width: 460, height: 340)
      let panel = MiniPanel(frame: frame)
      let content = MiniContent(onExpand: { [weak self] in self?.switchToOffice() },
                                onHide: { [weak self] in self?.mini?.orderOut(nil) })
      panel.contentView = content
      miniContent = content
      // Size and place it after the content is in (layout would shrink it),
      // from last time if that's still on a screen.
      panel.setFrameAutosaveName("officepals.mini")
      if !panel.setFrameUsingName("officepals.mini") || !onScreen(panel.frame) { panel.setFrame(frame, display: false) }
      mini = panel
    }
    if let holder = miniContent?.holder { put(web, in: holder, mini: true) }
    if let m = mini, !onScreen(m.frame) {
      let screen = NSScreen.main?.visibleFrame ?? m.frame
      m.setFrame(NSRect(x: screen.maxX - 480, y: screen.minY + 24, width: 460, height: 340), display: false)
    }
    mini?.orderFrontRegardless()
  }

  /// Move the page into a window, and tell it which layout to use.
  private func put(_ web: WKWebView, in holder: NSView, mini: Bool) {
    if web.superview !== holder {
      web.removeFromSuperview()
      web.translatesAutoresizingMaskIntoConstraints = false
      holder.addSubview(web)
      NSLayoutConstraint.activate([
        web.leadingAnchor.constraint(equalTo: holder.leadingAnchor), web.trailingAnchor.constraint(equalTo: holder.trailingAnchor),
        web.topAnchor.constraint(equalTo: holder.topAnchor), web.bottomAnchor.constraint(equalTo: holder.bottomAnchor),
      ])
    }
    miniMode = mini
    applyMode()
  }

  private func applyMode() {
    web.evaluateJavaScript("window.officepalsSetMini?.(\(miniMode))")
  }

  /// Mostly on one of the screens (not lost off an edge).
  private func onScreen(_ r: NSRect) -> Bool {
    NSScreen.screens.contains { s in
      let i = s.visibleFrame.intersection(r)
      return i.width >= r.width * 0.6 && i.height >= r.height * 0.6
    }
  }

  // The mini window and the full office are two views of the same office:
  // switching to one puts the other away.
  @objc func switchToMini() {
    office?.orderOut(nil)
    showMini()
  }

  @objc func switchToOffice() {
    showOffice()
    mini?.orderOut(nil)
  }

  @objc func hideAll() {
    mini?.orderOut(nil)
    office?.orderOut(nil)
  }

  /// Opened again, or asked from outside: show whichever view is in use.
  func showCurrent() {
    if let o = office, o.isVisible { switchToOffice() } else { switchToMini() }
  }

  /// Closing the full office goes back to the mini window, so the office is
  /// never lost (hide it from the menu, or with the mini window's ×).
  func windowWillClose(_ notification: Notification) {
    guard (notification.object as? NSWindow) === office else { return }
    DispatchQueue.main.async { [weak self] in self?.showMini() }
  }

  @objc func showOffice() {
    if office == nil {
      let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
                       styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                       backing: .buffered, defer: false)
      w.title = "officepals"
      w.titleVisibility = .hidden // the page has its own title
      w.titlebarAppearsTransparent = true
      w.isReleasedWhenClosed = false
      w.contentView = NSView()
      w.center()
      w.setFrameAutosaveName("officepals.office")
      w.delegate = self
      office = w
    }
    if let holder = office?.contentView { put(web, in: holder, mini: false) }
    NSApp.activate(ignoringOtherApps: true)
    office?.makeKeyAndOrderFront(nil)
  }

  // MARK: Menu bar

  private func setUpMenuBar() {
    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    updateStatusTitle()
    let menu = NSMenu()
    menu.addItem(withTitle: t("Mini window", "小窗"), action: #selector(switchToMini), keyEquivalent: "m")
    menu.addItem(withTitle: t("Full office", "大窗（完整办公室）"), action: #selector(switchToOffice), keyEquivalent: "o")
    menu.addItem(withTitle: t("Hide", "隐藏"), action: #selector(hideAll), keyEquivalent: "h")
    menu.addItem(withTitle: t("Turn alerts on / off", "开启 / 关闭提醒"), action: #selector(toggleAlerts), keyEquivalent: "")
    menu.addItem(.separator())
    menu.addItem(withTitle: t("Add the hooks", "添加 hooks"), action: #selector(installHooks), keyEquivalent: "")
    menu.addItem(withTitle: t("Remove the hooks…", "卸载 hooks…"), action: #selector(uninstallHooks), keyEquivalent: "")
    menu.addItem(.separator())
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    let about = menu.addItem(withTitle: "officepals \(version)", action: nil, keyEquivalent: "")
    about.isEnabled = false
    menu.addItem(withTitle: t("Quit officepals", "退出 officepals"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    menu.items.forEach { if $0.action != #selector(NSApplication.terminate(_:)) { $0.target = self } }
    statusItem.menu = menu
  }

  private func updateStatusTitle() {
    guard let button = statusItem?.button else { return }
    button.image = NSImage(systemSymbolName: waiting > 0 ? "person.2.badge.gearshape.fill" : "person.2.fill",
                           accessibilityDescription: "officepals")
    button.imagePosition = .imageLeading
    button.title = waiting > 0 ? " \(waiting)" : ""
    button.toolTip = waiting > 0 ? t("\(waiting) waiting on you", "\(waiting) 位在等你") : "officepals"
  }

  @objc private func toggleAlerts() {
    web.evaluateJavaScript("document.getElementById('alert-toggle').click()")
  }

  // MARK: The page's messages

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let msg = message.body as? [String: Any], let type = msg["type"] as? String else { return }
    switch type {
    case "waiting":
      waiting = msg["count"] as? Int ?? 0
      updateStatusTitle()
    case "chime":
      let name = ["strike": "Basso", "done": "Hero"][msg["kind"] as? String ?? ""] ?? "Glass"
      NSSound(named: NSSound.Name(name))?.play()
    case "notify":
      post(title: msg["title"] as? String ?? "officepals", body: msg["body"] as? String ?? "", tag: msg["tag"] as? String)
    case "askNotify":
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    case "showMini":
      switchToMini()
    default:
      break
    }
  }

  private func post(title: String, body: String, tag: String?) {
    let center = UNUserNotificationCenter.current()
    center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
      guard granted else { return }
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      center.add(UNNotificationRequest(identifier: tag ?? UUID().uuidString, content: content, trigger: nil))
    }
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                              withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([.banner, .list])
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                              withCompletionHandler done: @escaping () -> Void) {
    DispatchQueue.main.async { self.switchToOffice() }
    done()
  }

  // A (re)loaded page starts in the layout of the window it's in.
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { applyMode() }

  // A page that fails to load (the office restarting): try again shortly.
  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { webView.reload() }
  }

  private func fail(_ message: String) {
    let a = NSAlert()
    a.messageText = "officepals"
    a.informativeText = message
    NSApp.activate(ignoringOtherApps: true)
    a.runModal()
  }
}

// MARK: - Start

let app = NSApplication.shared
let delegate = AppDelegate()
signal(SIGTERM, SIG_IGN)
let sigterm = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
sigterm.setEventHandler { NSApp.terminate(nil) }
sigterm.resume()
app.delegate = delegate
app.setActivationPolicy(.accessory) // menu bar only, no Dock icon
app.run()
