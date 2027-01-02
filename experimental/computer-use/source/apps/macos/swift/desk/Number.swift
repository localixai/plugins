// A number set in a slider or a stepper: told to it, else step by step, else by the keys, whose steps are finer. Not every one
// stands where it is told to; it is left as near as it goes, and what it stands at is said.
import ApplicationServices
import Foundation

@available(macOS 13, *)
extension Hand {
    /// A control may show what it was told a moment later.
    private static let hears = Duration.milliseconds(500)

    func number(_ text: String, in node: Node, inPage: Bool) async throws(Words) -> String? {
        guard let want = Double(text.tidy) else { throw Words("it takes a number") }
        guard let was = await Self.stands(node) else { throw Words("it does not say what it stands at") }
        if Self.near(was, want) { return nil }
        // A page hears a number only as it would be typed.
        let telling = { @Sendable in inPage ? node.set(kAXValueAttribute, String(format: "%.10g", want) as CFString) : node.set(kAXValueAttribute, want as CFNumber) }
        var now = await Self.after(was, want, node, telling) ?? was
        if now == was, let place = await off({ Self.place(of: want, on: node) }), await !behind() {
            now = try await pressed(place, on: node, want, from: was)
        }
        if now == was {
            now = await Self.nearest(to: want, from: was) { from, up in
                await Self.after(from, want, node) { node.perform(up ? kAXIncrementAction : kAXDecrementAction) }
            }
        }
        if !Self.near(now, want), await !behind(), await focus(node) {
            try await front()
            let app = app
            now = await Self.nearest(to: want, from: now) { from, up in
                await Self.after(from, want, node) {
                    Chord(up ? "ArrowRight" : "ArrowLeft")?.press(in: app)
                    return true
                }
            }
        }
        if Self.near(now, want) { return nil }
        let stands = String(format: "%g", now)
        guard now != was else { throw Words("it does not take \(text.tidy.first(40)), and stands at \(stands) as before") }
        return "It stands at \(stands) now: that is as near to \(text.tidy.first(40)) as it goes."
    }

    /// Near it on the track, as a person presses it, where the app heeds no number: the steps from there are few.
    private func pressed(_ place: CGPoint, on node: Node, _ want: Double, from was: Double) async throws(Words) -> Double {
        try await front()
        let (app, before) = (app, Pointer.place)
        await Pointer.move(to: place)
        guard await off({ Self.stands(node, at: place, of: app) }) else {
            Pointer.giveBack(before, from: place)
            return was
        }
        await Pointer.press(at: place, back: before)
        return await Self.after(was, want, node) { true } ?? was
    }

    /// Where on a slider's track a number is; none, where it does not say how far it goes.
    private static func place(of want: Double, on node: Node) -> CGPoint? {
        guard node.string(kAXRoleAttribute) == kAXSliderRole, let frame = node.frame,
              let low = (node.value(kAXMinValueAttribute) as? NSNumber)?.doubleValue,
              let high = (node.value(kAXMaxValueAttribute) as? NSNumber)?.doubleValue else { return nil }
        return place(of: want, from: low, to: high, on: frame)
    }

    /// The knob's middle goes from half its own width to as much before the end.
    static func place(of want: Double, from low: Double, to high: Double, on frame: CGRect) -> CGPoint? {
        guard high > low, min(frame.width, frame.height) > 4, max(frame.width, frame.height) > 40 else { return nil }
        let part = min(1, max(0, (want - low) / (high - low)))
        let along = { (from: CGFloat, length: CGFloat, knob: CGFloat) in from + knob / 2 + (length - knob) * part }
        let knob = min(frame.width, frame.height, 20)
        if frame.width >= frame.height { return CGPoint(x: along(frame.minX, frame.width, knob), y: frame.midY) }
        return CGPoint(x: frame.midX, y: frame.minY + frame.maxY - along(frame.minY, frame.height, knob))
    }

    private static func stands(_ node: Node) async -> Double? {
        await off { (node.value(kAXValueAttribute) as? NSNumber)?.doubleValue }
    }

    /// What it comes to once `told` is done to it; none, where nothing changed.
    private static func after(_ from: Double, _ want: Double, _ node: Node, _ told: @escaping @Sendable () -> Bool) async -> Double? {
        guard await off(told) else { return nil }
        var last = from
        _ = await Paste.until(within: hears) {
            let now = await stands(node) ?? from
            defer { last = now }
            // It may glide there: it has come to rest once two looks are alike.
            return near(now, want) || (now != from && now == last)
        }
        return last == from ? nil : last
    }

    static func near(_ one: Double, _ want: Double) -> Bool { abs(one - want) < 1e-6 * max(1, abs(want)) }

    /// Where steps lead that each bring it nearer; one that led further away is taken back. `step`: what it stands at after one
    /// from there, up or down; none, it did not move.
    @MainActor
    static func nearest(to want: Double, from start: Double, step: @MainActor (Double, Bool) async -> Double?) async -> Double {
        var (now, limit) = (start, Limit(.seconds(4), 200))
        while !near(now, want), limit.spend() {
            let up = now < want
            guard let next = await step(now, up) else { break }
            if abs(next - want) >= abs(now - want) { return await step(next, !up) ?? next }
            now = next
        }
        return now
    }
}
