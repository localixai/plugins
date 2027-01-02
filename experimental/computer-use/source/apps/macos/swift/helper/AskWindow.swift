// The small window itself, at the top right of the screen the person is at, over every app and on every space. It never takes the
// keys: the person may be typing elsewhere, whose Return would be a yes, and an agent's keys in an app would go to it. It is answered by
// the pointer, and by whoever presses buttons for a person who uses none (VoiceOver).
import AppKit
import SwiftUI

@MainActor
final class AskWindow: AskShown {
    private static let margin: CGFloat = 12
    private var panel: AskPanel?

    func shows(_ ask: Ask, _ says: @escaping @MainActor (Bool) -> Void) {
        let panel = panel ?? AskPanel()
        self.panel = panel
        let view = AskHost(rootView: AskView(ask: ask, says: says))
        panel.contentView = view
        let size = view.fittingSize
        let screen = NSScreen.screens.first { $0.frame.contains(NSEvent.mouseLocation) } ?? NSScreen.main
        let room = screen?.visibleFrame ?? .zero
        panel.setFrame(NSRect(x: room.maxX - size.width - Self.margin, y: room.maxY - size.height - Self.margin, width: size.width, height: size.height), display: true)
        panel.setAccessibilityLabel(ask.head)
        comes(panel)
        let said = [ask.head, ask.said, ask.fact].compactMap(\.self).joined(separator: ". ")
        NSAccessibility.post(element: panel, notification: .announcementRequested, userInfo: [.announcement: said, .priority: NSAccessibilityPriorityLevel.high.rawValue])
    }

    func hides() {
        panel?.orderOut(nil)
        panel?.contentView = nil
    }

    private func comes(_ panel: NSPanel) {
        guard !panel.isVisible, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else {
            panel.alphaValue = 1
            return panel.orderFrontRegardless()
        }
        panel.alphaValue = 0
        panel.orderFrontRegardless()
        NSAnimationContext.runAnimationGroup { how in
            how.duration = 0.16
            how.timingFunction = CAMediaTimingFunction(name: .easeOut)
            panel.animator().alphaValue = 1
        }
    }
}

private final class AskPanel: NSPanel {
    init() {
        super.init(contentRect: .zero, styleMask: [.nonactivatingPanel, .borderless], backing: .buffered, defer: true)
        (isFloatingPanel, level, hidesOnDeactivate) = (true, .statusBar, false)
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        (isOpaque, backgroundColor, hasShadow, isReleasedWhenClosed) = (false, .clear, true, false)
        animationBehavior = .none
    }

    override var canBecomeKey: Bool { false }

    /// What this very program has pressed or typed is an agent's.
    override func sendEvent(_ event: NSEvent) {
        if event.cgEvent?.getIntegerValueField(.eventSourceUnixProcessID) == Int64(getpid()) { return }
        super.sendEvent(event)
    }
}

/// A press answers at once, and not only after one that brings the window the keys.
private final class AskHost: NSHostingView<AskView> {
    override func acceptsFirstMouse(for _: NSEvent?) -> Bool { true }
}

private struct AskView: View {
    private static let wide: CGFloat = 360
    let ask: Ask
    let says: @MainActor (Bool) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(ask.head).font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary)
            VStack(alignment: .leading, spacing: 4) {
                AskText(text: ask.said, most: 130).font(.system(size: 13, weight: .semibold))
                if let fact = ask.fact { AskText(text: fact, most: 180).font(.system(size: 12)).foregroundStyle(.secondary) }
            }
            HStack(spacing: 8) {
                Spacer(minLength: 0)
                Button(ask.no) { says(false) }.buttonStyle(AnswerStyle(isInk: false)).accessibilityLabel(ask.no)
                Button(ask.yes) { says(true) }.buttonStyle(AnswerStyle(isInk: true)).accessibilityLabel(ask.yes)
            }
            .padding(.top, 2)
        }
        .padding(14)
        .frame(width: Self.wide, alignment: .leading)
        .background(.thickMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(.primary.opacity(0.1), lineWidth: 0.5))
    }
}

/// Words with lines of their own: whole, or scrolled where there is no room for all of them.
private struct AskText: View {
    let text: String
    let most: CGFloat

    private var words: some View { Text(verbatim: text).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading) }

    var body: some View {
        ViewThatFits(in: .vertical) {
            words
            ScrollView { words }.frame(height: most)
        }
        .frame(maxHeight: most)
        .fixedSize(horizontal: false, vertical: true)
    }
}

private struct AnswerStyle: ButtonStyle {
    let isInk: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(isInk ? Color(nsColor: .windowBackgroundColor) : .primary)
            .padding(.horizontal, 12)
            .frame(minWidth: 60, minHeight: 26)
            .background(Color.primary.opacity(isInk ? 0.9 : 0.08), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            .opacity(configuration.isPressed ? 0.7 : 1)
            .contentShape(Rectangle())
    }
}
