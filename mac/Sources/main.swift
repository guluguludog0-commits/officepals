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
    minSize = Self.smallest
  }
  static let smallest = NSSize(width: 190, height: 135)
  override var canBecomeKey: Bool { true }
  override func noResponder(for eventSelector: Selector) {
    if !pageKey(self, eventSelector) { super.noResponder(for: eventSelector) }
  }
}

/// A key the page didn't use (walking with W/A/S/D, say) comes back up to the
/// window, and a window with no one to take it beeps. The page is the whole
/// window, so a key it lets go of is simply not needed: no beep.
func pageKey(_ w: NSWindow, _ sel: Selector) -> Bool {
  guard sel == #selector(NSResponder.keyDown(with:)) else { return false }
  var v = w.firstResponder as? NSView
  while let x = v { if x is WKWebView { return true }; v = x.superview }
  return false
}

/// The full office window: a plain window that doesn't beep at keys the page lets go of.
final class OfficeWindow: NSWindow {
  override func noResponder(for eventSelector: Selector) {
    if !pageKey(self, eventSelector) { super.noResponder(for: eventSelector) }
  }
}

/// Drag anywhere on it to move the window (a strip along the top); a
/// double-click opens the full office, like a double-click on the office.
final class DragStrip: NSView {
  var onDoubleClick: (() -> Void)?
  override func mouseDown(with event: NSEvent) {
    if event.clickCount == 2 { onDoubleClick?() } else { window?.performDrag(with: event) }
  }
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
    strip.onDoubleClick = onExpand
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

// MARK: - Faces in the Dock icon

/// The Dock icon is an empty little room. When there's something to tell
/// you, your assistant pops out of it in a round speech bubble, with a "!"
/// (someone's waiting on you) or a ✓ (a turn finished). The page takes
/// her portrait; this draws the bubble round it.
final class DockFaces: NSView {
  private var kind = ""              // "wait" or "done"; "" when the room is empty
  private var born = Date()
  private var timer: Timer?
  private let icon = NSApp.applicationIconImage ?? NSImage()
  static let POP = 0.5

  var kindShown: String { kind }

  /// Her portrait (taken once by the page; kept for every time after).
  var face: NSImage? { didSet { if !kind.isEmpty { NSApp.dockTile.display() } } }

  /// "wait", "done" or "" (the room empty again).
  func set(kind: String) {
    guard kind != self.kind else { return }
    let fresh = self.kind.isEmpty
    self.kind = kind
    if fresh && !kind.isEmpty { born = Date(); animate() } else { NSApp.dockTile.display() } // (already there: only the mark changes)
  }

  /// Redraw the tile for the pop-up (a Dock tile only redraws when asked).
  private func animate() {
    timer?.invalidate()
    let start = Date()
    timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 30, repeats: true) { [weak self] t in
      NSApp.dockTile.display()
      if Date().timeIntervalSince(start) > DockFaces.POP + 0.05 { t.invalidate(); self?.timer = nil }
    }
    NSApp.dockTile.display()
  }

  /// 0…1 with a little overshoot: the bubble pops out of the room and settles.
  private var pop: CGFloat {
    let x = min(1, Date().timeIntervalSince(born) / DockFaces.POP)
    let c1 = 1.0, c3 = c1 + 1 // easeOutBack, gently (it mustn't grow past the icon's edge)
    return CGFloat(1 + c3 * pow(x - 1, 3) + c1 * pow(x - 1, 2))
  }

  private func rgb(_ hex: Int, _ a: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: a)
  }

  override func draw(_ dirtyRect: NSRect) {
    icon.draw(in: bounds)
    guard let image = face, !kind.isEmpty, let ctx = NSGraphicsContext.current else { return }
    ctx.imageInterpolation = .high
    // From here on, the icon's own 1024 grid, y down (as in mac/icon/icon.svg).
    let k = bounds.width / 1024
    let flip = NSAffineTransform()
    flip.translateX(by: bounds.minX, yBy: bounds.maxY)
    flip.scaleX(by: k, yBy: -k)
    flip.concat()

    // The bubble: round, its tail pointing down into the room's corner. It
    // grows out of the tail's tip.
    let c = NSPoint(x: 680, y: 350), r: CGFloat = 170, tip = NSPoint(x: 512, y: 560)
    let p = pop
    let grow = NSAffineTransform()
    grow.translateX(by: tip.x, yBy: tip.y)
    grow.scale(by: max(0.01, 0.15 + 0.85 * p))
    grow.translateX(by: -tip.x, yBy: -tip.y)
    grow.concat()

    let bubble = NSBezierPath(ovalIn: NSRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r))
    let tail = NSBezierPath()
    tail.move(to: NSPoint(x: c.x - 120, y: c.y + 110))
    tail.line(to: tip)
    tail.line(to: NSPoint(x: c.x - 40, y: c.y + 165))
    tail.close()
    bubble.append(tail)
    NSGraphicsContext.saveGraphicsState()
    let sh = NSShadow()
    sh.shadowBlurRadius = 30 * k
    sh.shadowOffset = NSSize(width: 0, height: -14 * k) // (shadows ignore the flip: down is -)
    sh.shadowColor = rgb(0x1d3b2c, 0.3)
    sh.set()
    NSColor.white.setFill()
    bubble.fill()
    NSGraphicsContext.restoreGraphicsState()

    // Her, inside a pale round window in the bubble.
    let inner = NSRect(x: c.x - r + 14, y: c.y - r + 14, width: 2 * r - 28, height: 2 * r - 28)
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(ovalIn: inner).addClip()
    rgb(0xfff4f8).setFill()
    inner.fill()
    let face = NSRect(x: c.x - 205, y: c.y - 190, width: 410, height: 410)
    let upright = NSAffineTransform() // (the grid is y-down; the picture isn't)
    upright.translateX(by: 0, yBy: face.minY + face.maxY)
    upright.scaleX(by: 1, yBy: -1)
    upright.concat()
    image.draw(in: face, from: .zero, operation: .sourceOver, fraction: 1)
    NSGraphicsContext.restoreGraphicsState()

    // The mark, on the bubble's top right: "!" while someone waits on you, ✓ for a finished job.
    let d: CGFloat = 120, mc = NSPoint(x: c.x + 125, y: c.y - 125)
    let br = NSRect(x: mc.x - d / 2, y: mc.y - d / 2, width: d, height: d)
    NSGraphicsContext.saveGraphicsState()
    let sh2 = NSShadow()
    sh2.shadowBlurRadius = d * 0.12 * k
    sh2.shadowOffset = NSSize(width: 0, height: -d * 0.04 * k)
    sh2.shadowColor = rgb(0, 0.2)
    sh2.set()
    (kind == "wait" ? rgb(0xffa940) : rgb(0x5cbd80)).setFill()
    NSBezierPath(ovalIn: br).fill()
    NSGraphicsContext.restoreGraphicsState()
    NSColor.white.setStroke()
    NSColor.white.setFill()
    let mark = NSBezierPath()
    mark.lineWidth = d * 0.14
    mark.lineCapStyle = .round
    mark.lineJoinStyle = .round
    if kind == "wait" {
      mark.move(to: NSPoint(x: mc.x, y: br.minY + d * 0.24))
      mark.line(to: NSPoint(x: mc.x, y: mc.y + d * 0.04))
      mark.stroke()
      NSBezierPath(ovalIn: NSRect(x: mc.x - d * 0.08, y: br.maxY - d * 0.33, width: d * 0.16, height: d * 0.16)).fill()
    } else {
      mark.move(to: NSPoint(x: br.minX + d * 0.28, y: mc.y))
      mark.line(to: NSPoint(x: br.minX + d * 0.44, y: mc.y + d * 0.16))
      mark.line(to: NSPoint(x: br.maxX - d * 0.26, y: mc.y - d * 0.17))
      mark.stroke()
    }
  }
}

// MARK: - The app

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate,
  NSWindowDelegate, UNUserNotificationCenterDelegate {
  private var statusItem: NSStatusItem!
  private var server: Process?
  private var quitting = false
  private var updateState = "idle"
  private var offeredVersion = ""
  private var mini: MiniPanel?
  private var miniContent: MiniContent?
  private var office: NSWindow?
  private var wentFull = false // (full screen because you stepped into your assistant: undone when you step out)
  /// The office page. There is one, and it moves between the mini window and
  /// the full office, so both always show the same office (two pages would
  /// each run their own: who is having coffee, who dozes off).
  /// It speaks for the office (?owner: menu bar count, chimes, notifications).
  private lazy var web: WKWebView = makeWeb(query: "?app&owner&mini")
  private var miniMode = true
  private var waiting = 0
  private lazy var dockFaces: DockFaces = {
    let v = DockFaces(frame: NSRect(x: 0, y: 0, width: 128, height: 128))
    NSApp.dockTile.contentView = v
    return v
  }()
  /// The Mac apps (bundle ids; "" when unknown) of the sessions waiting on you
  /// (longest first) and of the finished jobs you haven't seen, from the page.
  private var dockWait: [String] = []
  private var dockDone: [String] = []
  private var dockCompletionIds: [String: String] = [:]
  private var dockSeenTimer: Timer?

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
    setUpMainMenu()
    setUpMenuBar()
    askAboutHooksOnce()
    startServer()
    waitForOffice { [weak self] in
      self?.showMini()
      #if SELFTEST
      // Grow and shrink every few seconds, to watch the switch.
      var big = false
      Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { _ in
        big.toggle()
        if big { self?.switchToOffice() } else { self?.switchToMini() }
      }
      #endif
    }
  }

  func applicationWillTerminate(_ notification: Notification) {
    quitting = true
    if let s = server, s.isRunning {
      s.terminate() // SIGTERM: the office saves its stats and stops
      s.waitUntilExit()
    }
  }

  // MARK: The Dock icon: what it shows, where it takes you

  private func updateDock() {
    dockFaces.set(kind: !dockWait.isEmpty ? "wait" : !dockDone.isEmpty ? "done" : "")
  }

  private func updateDockSeenTimer() {
    guard dockDone.contains(where: { !$0.isEmpty }) else {
      dockSeenTimer?.invalidate()
      dockSeenTimer = nil
      return
    }
    guard dockSeenTimer == nil else { return }
    // A user can switch chats inside the same app without an app activation.
    dockSeenTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
      self?.checkFrontSession()
    }
  }

  private func checkFrontSession() {
    guard let front = NSWorkspace.shared.frontmostApplication,
          let bundle = front.bundleIdentifier, dockDone.contains(bundle),
          let window = frontWindow(of: front),
          !window.title.isEmpty, window.title != front.localizedName else { return }
    web.callAsyncJavaScript(
      "window.__dockSeen?.(bundle, title)",
      arguments: ["bundle": bundle, "title": window.title],
      in: nil, in: .page, completionHandler: nil
    )
  }

  /// Clicking the Dock icon while it has something to tell you takes you
  /// there: to whoever has waited longest, else to a finished job's app.
  /// Otherwise (or when the app isn't known), the office as usual.
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
    let apps = dockWait.isEmpty ? dockDone : dockWait
    for bundle in apps where !bundle.isEmpty && bundle != Bundle.main.bundleIdentifier {
      guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundle) else { continue }
      // Capture the clicked turn before activation. A new turn may finish while
      // Launch Services is restoring the host's windows.
      let completionId = dockWait.isEmpty ? dockCompletionIds[bundle] : nil
      // Let AppKit finish reopening this app before bringing the host forward.
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        if self.office?.isVisible != true && self.mini?.isVisible != true { self.showMini() }
        let configuration = NSWorkspace.OpenConfiguration()
        configuration.activates = true
        // Opening an already running app also sends it a reopen event, so it
        // can restore its window even if all of its windows were hidden.
        NSWorkspace.shared.openApplication(at: url, configuration: configuration) { app, error in
          DispatchQueue.main.async {
            guard app != nil, error == nil else { self.showCurrent(); return }
            if let id = completionId {
              self.web.callAsyncJavaScript("window.__dockOpened?.(id)", arguments: ["id": id],
                                           in: nil, in: .page, completionHandler: nil)
            }
          }
        }
      }
      return false
    }
    showCurrent()
    return true
  }

  // MARK: The office server

  /// Use an existing local office server or start one with the bundled Node.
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
    runNode([cli] + args)
  }

  private func runNode(_ args: [String]) -> (ok: Bool, output: String) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: node)
    p.arguments = args
    let pipe = Pipe()
    p.standardOutput = pipe
    p.standardError = pipe
    do { try p.run() } catch { return (false, error.localizedDescription) }
    let out = String(data: pipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
    p.waitUntilExit()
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
    cfg.userContentController.addUserScript(WKUserScript(source: "window.officepalsCanUpdate = true",
                                                         injectionTime: .atDocumentStart, forMainFrameOnly: true))
    cfg.userContentController.add(self, name: "officepals")
    cfg.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "officepalsViewing")
    cfg.mediaTypesRequiringUserActionForPlayback = []
    let web = WKWebView(frame: .zero, configuration: cfg)
    web.navigationDelegate = self
    web.uiDelegate = self // (lets the page take the mouse to look round: see the pointer lock below)
    web.setValue(false, forKey: "drawsBackground")
    if #available(macOS 13.3, *) { web.isInspectable = true }
    web.load(URLRequest(url: URL(string: OFFICE + query)!))
    return web
  }

  /// The mini window opens at its smallest (you can make it bigger while it's
  /// up), where you last left it: in the bottom-right corner the first time.
  @objc func showMini() {
    let m = prepareMini()
    if let holder = miniContent?.holder { put(web, in: holder, mini: true) }
    m.orderFrontRegardless()
  }

  /// The mini window, made if need be and placed (smallest, on a screen), not shown.
  private func prepareMini() -> MiniPanel {
    if mini == nil {
      let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
      let frame = defaultMiniFrame(on: screen)
      let panel = MiniPanel(frame: frame)
      let content = MiniContent(onExpand: { [weak self] in self?.switchToOffice() },
                                onHide: { [weak self] in self?.mini?.orderOut(nil) })
      panel.contentView = content
      miniContent = content
      // Size and place it after the content is in (layout would shrink it),
      // from last time if that's still on a screen.
      panel.setFrameAutosaveName("officepals.mini")
      if !panel.setFrameUsingName("officepals.mini") || !onScreen(panel.frame) {
        panel.setFrame(frame, display: false)
      } else if !UserDefaults.standard.bool(forKey: "officepals.miniBottomRightRestored"),
                UserDefaults.standard.bool(forKey: "officepals.miniPlacementUpdated"),
                let savedScreen = panel.screen?.visibleFrame {
        // Restore the default for windows parked at the previous top-right position.
        let saved = panel.frame
        if abs(saved.maxX - savedScreen.maxX) <= 32 && abs(saved.maxY - savedScreen.maxY) <= 36 {
          panel.setFrame(defaultMiniFrame(on: savedScreen), display: false)
        }
      }
      UserDefaults.standard.set(true, forKey: "officepals.miniBottomRightRestored")
      mini = panel
    }
    let m = mini!
    if !onScreen(m.frame) {
      let screen = NSScreen.main?.visibleFrame ?? m.frame
      m.setFrame(defaultMiniFrame(on: screen), display: false)
    }
    shrink(m)
    return m
  }

  private func defaultMiniFrame(on screen: NSRect) -> NSRect {
    let size = MiniPanel.smallest
    return NSRect(x: screen.maxX - size.width - 20, y: screen.minY + 24,
                  width: size.width, height: size.height)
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

  /// Tell the page its layout. A page that's (re)loading, after a switch of
  /// language say, may not be ready for it yet: it reads officepalsWantMini
  /// once it is (the load event comes before its script has finished).
  private func applyMode() {
    web.evaluateJavaScript("window.officepalsWantMini = \(miniMode); window.officepalsSetMini?.(\(miniMode))")
  }

  /// Back to the smallest size, keeping the corner nearest the screen's edge
  /// where it is (a window in the bottom-right corner stays there).
  private func shrink(_ w: NSWindow) {
    let f = w.frame, size = MiniPanel.smallest
    guard f.size != size else { return }
    let screen = w.screen?.visibleFrame ?? NSScreen.main?.visibleFrame ?? f
    let x = f.midX > screen.midX ? f.maxX - size.width : f.minX
    let y = f.midY > screen.midY ? f.maxY - size.height : f.minY
    w.setFrame(NSRect(x: x, y: y, width: size.width, height: size.height), display: true)
  }

  /// Mostly on one of the screens (not lost off an edge).
  private func onScreen(_ r: NSRect) -> Bool {
    NSScreen.screens.contains { s in
      let i = s.visibleFrame.intersection(r)
      return i.width >= r.width * 0.6 && i.height >= r.height * 0.6
    }
  }

  // The mini window and the full office are two views of the same office:
  // switching to one puts the other away, the one window growing into (or
  // shrinking down to) the other. Resizing a real window frame by frame
  // stutters (the page relays out and the office redraws at every size), so
  // the move is done by the GPU instead: a picture of the office as it is now
  // flies from one window's place to the other's, while the other window gets
  // the page ready unseen; a sharp picture of it fades in on the way, and when
  // the move ends the real window takes over, looking exactly the same.
  @objc func switchToMini() {
    guard !morphing else { return }
    guard let o = office, o.isVisible, !o.isMiniaturized, !reduceMotion else {
      office?.orderOut(nil)
      return showMini()
    }
    let m = prepareMini()
    morph(from: o, to: m, place: { [weak self] in
      guard let self else { return }
      if let holder = self.miniContent?.holder { self.put(self.web, in: holder, mini: true) }
      m.orderFrontRegardless()
    }, done: {})
  }

  @objc func switchToOffice() {
    guard !morphing else { return }
    guard let m = mini, m.isVisible, !reduceMotion else {
      showOffice()
      mini?.orderOut(nil)
      return
    }
    let o = prepareOffice()
    titleBar(of: o)?.alphaValue = 0
    morph(from: m, to: o, place: { [weak self] in self?.showOffice() }, done: { [weak self] in
      NSAnimationContext.runAnimationGroup { ctx in
        ctx.duration = 0.15
        self?.titleBar(of: o)?.animator().alphaValue = 1
      }
    })
  }

  /// How long the move takes.
  #if SELFTEST
  private let MORPH_SEC = 2.0 // slowed down, to look at it frame by frame
  #else
  private let MORPH_SEC = 0.32
  #endif
  private var morphing = false
  private var reduceMotion: Bool { NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }

  /// Move from `from` to `to` (see above). `place` puts the page in `to` and
  /// shows it (it's kept see-through until the end); `done` runs after.
  private func morph(from: NSWindow, to: NSWindow, place: @escaping () -> Void, done: @escaping () -> Void) {
    morphing = true
    let a = from.frame, b = to.frame
    web.takeSnapshot(with: nil) { [weak self] before, _ in
      guard let self else { return }
      guard let before, let screen = from.screen ?? NSScreen.main else {
        from.orderOut(nil); place(); self.morphing = false; done()
        return
      }
      // A see-through window over the whole screen, for the picture to fly in.
      let fly = NSWindow(contentRect: screen.frame, styleMask: .borderless, backing: .buffered, defer: false)
      fly.isReleasedWhenClosed = false
      fly.isOpaque = false
      fly.backgroundColor = .clear
      fly.ignoresMouseEvents = true
      fly.level = NSWindow.Level(rawValue: NSWindow.Level.floating.rawValue + 1)
      fly.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
      let root = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
      root.wantsLayer = true
      fly.contentView = root
      // The picture: laid out at `to`'s size and place, transformed to sit on `from`.
      let card = CALayer()
      card.bounds = CGRect(origin: .zero, size: b.size)
      card.position = CGPoint(x: b.midX - screen.frame.minX, y: b.midY - screen.frame.minY)
      card.shadowOpacity = 0.28
      card.shadowRadius = 22
      card.shadowOffset = CGSize(width: 0, height: -8)
      card.shadowPath = CGPath(roundedRect: card.bounds, cornerWidth: 12, cornerHeight: 12, transform: nil)
      let clip = CALayer()
      clip.frame = card.bounds
      clip.cornerRadius = 12
      clip.masksToBounds = true
      card.addSublayer(clip)
      let picture = { (image: NSImage) -> CALayer in
        let l = CALayer()
        l.frame = clip.bounds
        l.contents = image
        l.contentsGravity = .resize
        l.contentsScale = screen.backingScaleFactor
        return l
      }
      clip.addSublayer(picture(before))
      root.layer?.addSublayer(card)
      let onA = CATransform3DConcat(CATransform3DMakeScale(a.width / b.width, a.height / b.height, 1),
                                    CATransform3DMakeTranslation(a.midX - b.midX, a.midY - b.midY, 0))
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      card.transform = onA
      CATransaction.commit()
      fly.orderFrontRegardless()
      from.orderOut(nil)

      let began = CACurrentMediaTime()
      let move = CABasicAnimation(keyPath: "transform")
      move.fromValue = onA
      move.toValue = CATransform3DIdentity
      move.duration = self.MORPH_SEC
      move.timingFunction = CAMediaTimingFunction(controlPoints: 0.25, 0.8, 0.25, 1) // quick, then settling
      card.transform = CATransform3DIdentity
      card.add(move, forKey: "move")

      // Meanwhile the real window gets the page, unseen, at its own size.
      to.alphaValue = 0
      place()
      var settled = false
      let finish = {
        guard !settled else { return }
        settled = true
        to.alphaValue = 1 // looks just like the picture over it
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
          fly.orderOut(nil)
          self.morphing = false
          done()
        }
      }
      self.whenDrawn {
        self.web.takeSnapshot(with: nil) { after, _ in
          let left = max(0.12, self.MORPH_SEC - (CACurrentMediaTime() - began))
          guard let after else {
            DispatchQueue.main.asyncAfter(deadline: .now() + left, execute: finish)
            return
          }
          // The sharp picture of where we're going fades in over the old one.
          let sharp = picture(after)
          clip.addSublayer(sharp)
          let fade = CABasicAnimation(keyPath: "opacity")
          fade.fromValue = 0
          fade.toValue = 1
          fade.duration = left
          sharp.add(fade, forKey: "fade")
          DispatchQueue.main.asyncAfter(deadline: .now() + left + 0.02, execute: finish)
        }
      }
      // Never stuck: whatever happens, the real window shows.
      DispatchQueue.main.asyncAfter(deadline: .now() + self.MORPH_SEC + 1.5, execute: finish)
    }
  }

  /// Once the page has drawn a couple of frames (at its new size and layout).
  private func whenDrawn(_ run: @escaping () -> Void) {
    var ran = false
    let once = { if !ran { ran = true; run() } }
    web.callAsyncJavaScript("await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))",
                            arguments: [:], in: nil, in: .page) { _ in once() }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.25, execute: once) // a page that draws nothing (hidden)
  }

  /// The traffic lights and the "Mini window" button.
  private func titleBar(of w: NSWindow) -> NSView? { w.standardWindowButton(.closeButton)?.superview?.superview }

  @objc func hideAll() {
    mini?.orderOut(nil)
    office?.orderOut(nil)
  }

  /// Opened again, or asked from outside: show whichever view is in use.
  func showCurrent() {
    if let o = office, o.isVisible { switchToOffice() } else { switchToMini() }
  }

  /// Closing the full office (its red button, ⌘W) shrinks it back into the
  /// mini window, so the office is never lost (hide it from the menu, or with
  /// the mini window's ×).
  func windowShouldClose(_ sender: NSWindow) -> Bool {
    guard sender === office else { return true }
    switchToMini()
    return false
  }

  /// "Mini window", in the title bar right next to the traffic lights.
  private func miniButton() -> NSTitlebarAccessoryViewController {
    // A white pill with dark text: it sits on the office's light background,
    // where the system's see-through title-bar style was hard to read.
    let ink = NSColor(white: 0.18, alpha: 0.82) // a soft black
    let b = NSButton(title: "", target: self, action: #selector(switchToMini))
    b.attributedTitle = NSAttributedString(string: t("Mini window", "缩成小窗"), attributes: [
      .font: NSFont.systemFont(ofSize: 12, weight: .semibold), .foregroundColor: ink,
    ])
    b.image = NSImage(systemSymbolName: "arrow.down.right.and.arrow.up.left", accessibilityDescription: nil)?
      .withSymbolConfiguration(.init(pointSize: 10.5, weight: .bold))
    b.contentTintColor = ink
    b.imagePosition = .imageLeading
    b.imageHugsTitle = true // icon and label together, centred in the pill
    b.isBordered = false
    b.wantsLayer = true
    b.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.92).cgColor
    b.layer?.cornerRadius = 11
    b.layer?.borderWidth = 1
    b.layer?.borderColor = NSColor(white: 0, alpha: 0.12).cgColor
    b.toolTip = t("Put the office away into the floating mini window (⌘1)", "收起大窗，回到浮在桌面上的小窗（⌘1）")
    b.translatesAutoresizingMaskIntoConstraints = false
    let width = b.fittingSize.width + 18
    let holder = NSView(frame: NSRect(x: 0, y: 0, width: width + 10, height: 28))
    holder.addSubview(b)
    NSLayoutConstraint.activate([
      b.leadingAnchor.constraint(equalTo: holder.leadingAnchor, constant: 8),
      b.centerYAnchor.constraint(equalTo: holder.centerYAnchor),
      b.widthAnchor.constraint(equalToConstant: width),
      b.heightAnchor.constraint(equalToConstant: 22),
    ])
    let acc = NSTitlebarAccessoryViewController()
    acc.view = holder
    acc.layoutAttribute = .leading
    return acc
  }

  @objc func showOffice() {
    let o = prepareOffice()
    put(web, in: o.contentView!, mini: false)
    NSApp.activate(ignoringOtherApps: true)
    o.makeKeyAndOrderFront(nil)
  }

  /// The full office window, made if need be, not shown.
  private func prepareOffice() -> NSWindow {
    if office == nil {
      let w = OfficeWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 760),
                       styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                       backing: .buffered, defer: false)
      w.title = "officepals"
      w.titleVisibility = .hidden // the page has its own title
      w.titlebarAppearsTransparent = true
      w.isReleasedWhenClosed = false
      w.contentView = NSView()
      w.addTitlebarAccessoryViewController(miniButton())
      w.center()
      w.setFrameAutosaveName("officepals.office")
      w.delegate = self
      office = w
    }
    return office!
  }

  // MARK: Menu bar

  /// The app's own menus (shown while it's the active app): quit, copy, the windows.
  private func setUpMainMenu() {
    let main = NSMenu()
    let appMenu = NSMenu()
    appMenu.addItem(withTitle: t("About officepals", "关于 officepals"), action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
    appMenu.addItem(.separator())
    appMenu.addItem(withTitle: t("Add the hooks", "添加 hooks"), action: #selector(installHooks), keyEquivalent: "").target = self
    appMenu.addItem(withTitle: t("Remove the hooks…", "卸载 hooks…"), action: #selector(uninstallHooks), keyEquivalent: "").target = self
    appMenu.addItem(.separator())
    appMenu.addItem(withTitle: t("Hide officepals", "隐藏 officepals"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    appMenu.addItem(withTitle: t("Quit officepals", "退出 officepals"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    main.addItem(withTitle: "officepals", action: nil, keyEquivalent: "").submenu = appMenu

    let edit = NSMenu(title: t("Edit", "编辑"))
    edit.addItem(withTitle: t("Copy", "拷贝"), action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    edit.addItem(withTitle: t("Select All", "全选"), action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    main.addItem(withTitle: edit.title, action: nil, keyEquivalent: "").submenu = edit

    let win = NSMenu(title: t("Window", "窗口"))
    win.addItem(withTitle: t("Mini window", "小窗"), action: #selector(switchToMini), keyEquivalent: "1").target = self
    win.addItem(withTitle: t("Full office", "大窗（完整办公室）"), action: #selector(switchToOffice), keyEquivalent: "2").target = self
    win.addItem(.separator())
    win.addItem(withTitle: t("Minimize", "最小化"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    win.addItem(withTitle: t("Close", "关闭"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    main.addItem(withTitle: win.title, action: nil, keyEquivalent: "").submenu = win
    NSApp.windowsMenu = win
    NSApp.mainMenu = main
  }

  /// Right-click on the Dock icon.
  func applicationDockMenu(_ sender: NSApplication) -> NSMenu? {
    let menu = NSMenu()
    menu.addItem(withTitle: t("Mini window", "小窗"), action: #selector(switchToMini), keyEquivalent: "").target = self
    menu.addItem(withTitle: t("Full office", "大窗（完整办公室）"), action: #selector(switchToOffice), keyEquivalent: "").target = self
    menu.addItem(withTitle: t("Switch alerts (only what others miss → all → off)", "切换提醒（只补漏 → 全部 → 关闭）"), action: #selector(toggleAlerts), keyEquivalent: "").target = self
    return menu
  }

  private func setUpMenuBar() {
    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    updateStatusTitle()
    let menu = NSMenu()
    menu.addItem(withTitle: t("Mini window", "小窗"), action: #selector(switchToMini), keyEquivalent: "m")
    menu.addItem(withTitle: t("Full office", "大窗（完整办公室）"), action: #selector(switchToOffice), keyEquivalent: "o")
    menu.addItem(withTitle: t("Hide", "隐藏"), action: #selector(hideAll), keyEquivalent: "h")
    menu.addItem(withTitle: t("Switch alerts (only what others miss → all → off)", "切换提醒（只补漏 → 全部 → 关闭）"), action: #selector(toggleAlerts), keyEquivalent: "")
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
    NSApp.dockTile.badgeLabel = waiting > 0 ? "\(waiting)" : nil // on the Dock icon too
  }

  @objc private func toggleAlerts() {
    web.evaluateJavaScript("document.getElementById('alert-toggle').click()")
  }

  // MARK: The page's messages

  private func isViewingSession(bundle: String, title: String, onlySession: Bool) -> Bool {
    guard !bundle.isEmpty, let front = NSWorkspace.shared.frontmostApplication,
          front.bundleIdentifier == bundle, let window = frontWindow(of: front) else { return false }
    if !title.isEmpty && window.title == title { return true }
    // Some hosts, or macOS without window title access, leave a generic title.
    // Only infer the current session if there is one known session and one window.
    return onlySession && window.count == 1 && (window.title.isEmpty || window.title == front.localizedName)
  }

  private func frontWindow(of front: NSRunningApplication) -> (title: String, count: Int)? {
    guard !front.isHidden else { return nil }
    let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
      as? [[String: Any]] ?? []
    let visible = windows.filter {
      guard ($0[kCGWindowOwnerPID as String] as? Int32) == front.processIdentifier,
            ($0[kCGWindowLayer as String] as? Int) == 0,
            let bounds = $0[kCGWindowBounds as String] as? [String: CGFloat] else { return false }
      return (bounds["Width"] ?? 0) >= 160 && (bounds["Height"] ?? 0) >= 100
    }
    guard let window = visible.first else { return nil }
    let title = (window[kCGWindowName as String] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return (title, visible.count)
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                             replyHandler: @escaping (Any?, String?) -> Void) {
    guard message.name == "officepalsViewing", message.frameInfo.isMainFrame,
          let request = message.body as? [String: Any], let bundle = request["bundle"] as? String else {
      replyHandler(false, nil)
      return
    }
    replyHandler(isViewingSession(bundle: bundle, title: request["title"] as? String ?? "",
                                  onlySession: request["onlySession"] as? Bool ?? false), nil)
  }

  private func sendUpdateState() {
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    web.callAsyncJavaScript("window.officepalsUpdateState?.(state, current, latest)",
                            arguments: ["state": updateState, "current": version, "latest": offeredVersion],
                            in: nil, in: .page, completionHandler: nil)
  }

  private func updateApp(download: Bool) {
    guard updateState != "checking", updateState != "downloading", !download || updateState == "available" else { return }
    updateState = download ? "downloading" : "checking"
    sendUpdateState()
    let helper = resources.appendingPathComponent("app/src/update.mjs").path
    let args = download ? [helper, "download", offeredVersion] : [helper, "check"]
    DispatchQueue.global(qos: .utility).async {
      let result = self.runNode(args)
      let data = try? JSONDecoder().decode([String: String].self, from: Data(result.output.utf8))
      DispatchQueue.main.async {
        guard !self.quitting else { return }
        if result.ok, let data, let state = data["status"] {
          if download, let path = data["path"] {
            if NSWorkspace.shared.open(URL(fileURLWithPath: path)) { NSApp.terminate(nil); return }
            self.updateState = "error"
          } else {
            self.updateState = state
            self.offeredVersion = state == "available" ? data["version"] ?? "" : ""
          }
        } else { self.updateState = "error" }
        self.sendUpdateState()
      }
    }
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let msg = message.body as? [String: Any], let type = msg["type"] as? String else { return }
    switch type {
    case "updateState", "checkUpdate", "downloadUpdate":
      let origin = message.frameInfo.securityOrigin
      guard message.frameInfo.isMainFrame, origin.protocol == "http", origin.host == "127.0.0.1", origin.port == PORT else { return }
      if type == "updateState" { sendUpdateState() }
      else { updateApp(download: type == "downloadUpdate") }
    case "postcard":
      let origin = message.frameInfo.securityOrigin
      guard message.frameInfo.isMainFrame, origin.protocol == "http", origin.host == "127.0.0.1", origin.port == PORT else { return }
      let prefix = "data:image/png;base64,"
      var saved = false
      if let png = msg["png"] as? String, png.hasPrefix(prefix), png.utf8.count < 24_000_000,
         let data = Data(base64Encoded: String(png.dropFirst(prefix.count))),
         data.starts(with: [137,80,78,71,13,10,26,10]),
         let pictures = FileManager.default.urls(for: .picturesDirectory, in: .userDomainMask).first {
        let dir = pictures.appendingPathComponent("OfficePals图片", isDirectory: true)
        do {
          try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
          try data.write(to: dir.appendingPathComponent("OfficePals-" + UUID().uuidString + ".png"), options: .atomic)
          saved = true
        } catch { saved = false }
      }
      web.evaluateJavaScript("window.officepalsPhotoSaved?.(\(saved))")
    case "waiting":
      waiting = msg["count"] as? Int ?? 0
      updateStatusTitle()
    case "chime":
      let name = ["strike": "Basso", "done": "Hero"][msg["kind"] as? String ?? ""] ?? "Glass"
      NSSound(named: NSSound.Name(name))?.play()
    case "notify":
      post(title: msg["title"] as? String ?? "officepals", body: msg["body"] as? String ?? "", tag: msg["tag"] as? String)
    case "dock":
      if let str = msg["image"] as? String, let comma = str.firstIndex(of: ","),
         let data = Data(base64Encoded: String(str[str.index(after: comma)...])), let img = NSImage(data: data) {
        dockFaces.face = img
      }
      dockWait = (msg["wait"] as? [String]) ?? []
      dockDone = (msg["done"] as? [String]) ?? []
      dockCompletionIds = (msg["completionIds"] as? [String: String]) ?? [:]
      updateDock()
      updateDockSeenTimer()
    case "askNotify":
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    case "showMini":
      switchToMini()
    case "showOffice":
      switchToOffice()
    case "fullscreen":
      // stepping into your assistant fills the screen (the mouse looks round and
      // can't run off the window); back to the overview, back to a window
      guard let o = office, o.isVisible else { break }
      let on = msg["on"] as? Bool ?? false, isFull = o.styleMask.contains(.fullScreen)
      if on && !isFull { wentFull = true; o.toggleFullScreen(nil) }
      else if !on && isFull && wentFull { wentFull = false; o.toggleFullScreen(nil) }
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
    let tag = response.notification.request.identifier
    DispatchQueue.main.async {
      self.switchToOffice()
      // the weekly report: open on the week's page
      if tag.hasPrefix("week-") { self.web.evaluateJavaScript("window.__openWeek && window.__openWeek()") }
    }
    done()
  }

  // A (re)loaded page starts in the layout of the window it's in.
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { applyMode() }

  // Looking round as in a game: the page locks the pointer to the view. WebKit asks
  // its UI delegate first, through methods it hasn't made public (older and newer
  // WebKit); with no answer the page never gets the mouse. (Esc gives it back.)
  @objc(_webViewRequestPointerLock:)
  func webViewRequestPointerLock(_ webView: WKWebView) {
    let allow = NSSelectorFromString("_didAllowPointerLock")
    if webView.responds(to: allow) { webView.perform(allow) }
  }
  @objc(_webViewDidRequestPointerLock:completionHandler:)
  func webViewDidRequestPointerLock(_ webView: WKWebView, completionHandler: @escaping (Bool) -> Void) {
    completionHandler(true)
  }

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
app.setActivationPolicy(.regular) // in the Dock (and the menu bar)
app.run()
