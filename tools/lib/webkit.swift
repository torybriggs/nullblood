// One page in the WebKit of this Mac, the engine of Safari, for `withSafari` in safari.mjs. It reads one command on each line:
// {"open": url}, {"run": body of an async function that gives a string},
// {"size": [width, height]}, {"shot": path of a PNG} or {"mouse": "down", "drag", "up" or "wheel", "at": [x, y], "by": pixels of the wheel}.
// It writes one line of JSON for each. A Mac has no touch: these are events of a real mouse, so WebKit finds the element by itself.
// A page opens no sound output, unless the program starts with `sound`: its AudioContext never runs.
// The graphics process belongs to this program and ends with it. It ends when its input closes, thus also after a killed test.
import AppKit
import WebKit

final class Page: NSObject, WKNavigationDelegate {
  let window: NSWindow
  let view: WKWebView
  /// A command `open` waits. A page that a link opens gives no line.
  var opening = false

  override init() {
    let settings = WKWebViewConfiguration()
    settings.websiteDataStore = .nonPersistent()
    settings.applicationNameForUserAgent = "Version/26.0 Safari/605.1.15"
    settings.mediaTypesRequiringUserActionForPlayback = []
    if !CommandLine.arguments.contains("sound") {
      let silent = "window.AudioContext = class extends AudioContext { constructor(o) { super(o); super.suspend() } resume() { return new Promise(() => {}) } }"
      settings.userContentController.addUserScript(WKUserScript(source: silent, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    }
    let frame = NSRect(x: 0, y: 0, width: 1024, height: 720)
    view = WKWebView(frame: frame, configuration: settings)
    // Outside the screen. Without this switch WebKit gives a page that nobody sees no animation frames.
    let occlusion = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
    if view.responds(to: occlusion) { _ = view.perform(occlusion, with: nil) }
    window = NSWindow(contentRect: frame, styleMask: .borderless, backing: .buffered, defer: false)
    super.init()
    view.navigationDelegate = self
    window.contentView = view
    window.setFrameOrigin(NSPoint(x: -20000, y: -20000))
    window.orderBack(nil)
  }

  func answer(_ reply: [String: Any]) {
    FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: reply) + Data("\n".utf8))
  }

  func opened(_ reply: [String: Any]) {
    if opening { opening = false; answer(reply) }
  }

  /// `at`: CSS pixels from the upper left corner of the page.
  func mouse(_ kind: String, _ at: NSPoint, _ by: Double) {
    let place = NSPoint(x: at.x, y: view.bounds.height - at.y)
    func event(_ type: NSEvent.EventType) -> NSEvent {
      NSEvent.mouseEvent(with: type, location: place, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: type == .leftMouseUp ? 0 : 1)!
    }
    switch kind {
    case "down": view.mouseDown(with: event(.leftMouseDown))
    case "drag": view.mouseDragged(with: event(.leftMouseDragged))
    case "up": view.mouseUp(with: event(.leftMouseUp))
    default:
      guard let wheel = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: Int32(-by), wheel2: 0, wheel3: 0) else { return }
      // An event with no window has its place on the screen, and WebKit reads that as a place in the window.
      wheel.location = CGPoint(x: place.x, y: (NSScreen.screens.first?.frame.height ?? 0) - place.y)
      if let event = NSEvent(cgEvent: wheel) { view.scrollWheel(with: event) }
    }
  }

  func obey(_ line: String) {
    guard let command = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else { return answer(["error": "not a command"]) }
    if let text = command["open"] as? String, let url = URL(string: text) {
      opening = true
      view.load(URLRequest(url: url))
    } else if let body = command["run"] as? String {
      view.callAsyncJavaScript(body, arguments: [:], in: nil, in: .page) { result in
        switch result {
        case .success(let value): self.answer(["value": value as? String ?? ""])
        case .failure(let error): self.answer(["error": (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription])
        }
      }
    } else if let size = command["size"] as? [Double], size.count == 2 {
      window.setContentSize(NSSize(width: size[0], height: size[1]))
      answer(["value": ""])
    } else if let kind = command["mouse"] as? String, let at = command["at"] as? [Double], at.count == 2 {
      mouse(kind, NSPoint(x: at[0], y: at[1]), command["by"] as? Double ?? 0)
      answer(["value": ""])
    } else if let path = command["shot"] as? String {
      view.takeSnapshot(with: nil) { image, error in
        guard let data = image?.tiffRepresentation, let png = NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:]),
              (try? png.write(to: URL(fileURLWithPath: path))) != nil else { return self.answer(["error": error?.localizedDescription ?? "no picture"]) }
        self.answer(["value": ""])
      }
    } else {
      answer(["error": "not a command"])
    }
  }

  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) { opened(["value": ""]) }
  func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { opened(["error": error.localizedDescription]) }
  func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { opened(["error": error.localizedDescription]) }
  func webViewWebContentProcessDidTerminate(_ view: WKWebView) { answer(["error": "the page process ended"]) }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let page = Page()
Thread.detachNewThread {
  while let line = readLine() { DispatchQueue.main.async { page.obey(line) } }
  exit(0)
}
app.run()
