// The leaves the system gives: to read and work other apps, and to see their windows.
import AppKit
import ApplicationServices

enum Access {
    static var reads: Bool { AXIsProcessTrusted() }

    /// A picture of one window can be taken since macOS 14.
    static var sees: Bool {
        guard #available(macOS 14, *) else { return false }
        return CGPreflightScreenCaptureAccess()
    }

    /// The system asks, by which this program comes into the list on its page; and that page is shown, where the person gives the leave.
    @MainActor static func askToRead() {
        _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
        show("Privacy_Accessibility")
    }

    @MainActor static func askToSee() {
        guard #available(macOS 14, *), !CGRequestScreenCaptureAccess() else { return }
        show("Privacy_ScreenCapture")
    }

    /// The system's own page of one leave.
    @MainActor static func show(_ page: String) {
        let page = "x-apple.systempreferences:com.apple.preference.security?\(page)"
        if let page = URL(string: page) { NSWorkspace.shared.open(page) }
    }
}
