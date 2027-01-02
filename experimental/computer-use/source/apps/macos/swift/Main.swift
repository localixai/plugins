// The helper app: it has the leaves the system gives, and lends them to the MCP servers of this user that the person lets. It is a
// program of the background, with one small window.
import AppKit

@main
struct Main {
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let helper = MainActor.assumeIsolated { Helper() }
        app.delegate = helper
        withExtendedLifetime(helper) { app.run() }
    }
}
