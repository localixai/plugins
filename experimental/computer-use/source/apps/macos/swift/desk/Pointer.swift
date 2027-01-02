// The pointer, moved for the person and given back: for what an app lets be done with it in no other way.
import CoreGraphics

@available(macOS 13, *)
enum Pointer {
    /// Between two moves of a drag, and for what is under the pointer to see it.
    private static let step = Duration.milliseconds(16)
    private static let rest = Duration.milliseconds(50)

    static var place: CGPoint { CGEvent(source: nil)?.location ?? .zero }

    /// `times` presses at a point, once the pointer is there; then it is given `back`.
    static func press(at point: CGPoint, _ button: CGMouseButton = .left, times: Int = 1, back before: CGPoint) async {
        let (down, up): (CGEventType, CGEventType) = button == .right ? (.rightMouseDown, .rightMouseUp) : (.leftMouseDown, .leftMouseUp)
        for time in 1 ... times {
            post(down, point, button, time)
            post(up, point, button, time)
        }
        await rests()
        giveBack(before, from: point)
    }

    /// It stays there: what shows under a pointer goes with it.
    static func move(to point: CGPoint) async {
        post(.mouseMoved, point)
        try? await Task.sleep(for: rest)
    }

    static func drag(from: CGPoint, to: CGPoint) async {
        let (before, steps) = (place, 20)
        await move(to: from)
        post(.leftMouseDown, from)
        try? await Task.sleep(for: rest)
        for step in 1 ... steps {
            let part = CGFloat(step) / CGFloat(steps)
            post(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part))
            try? await Task.sleep(for: Self.step)
        }
        // What it is dropped on has a moment to see it.
        try? await Task.sleep(for: rest * 3)
        post(.leftMouseUp, to)
        await rests()
        giveBack(before, from: to)
    }

    /// Turns the wheel under the pointer, by so many points of the screen: down, where that is more than none.
    static func wheel(at point: CGPoint, by down: Double) {
        let by = Int32(max(-1_000_000, min(1_000_000, -down)))
        let event = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: by, wheel2: 0, wheel3: 0)
        event?.location = point
        event?.post(tap: .cghidEventTap)
    }

    /// Goes on against an edge of the screen, as a hand does: what hides there comes by that, and not by one move to it.
    static func push(to point: CGPoint, by step: CGVector) async {
        for _ in 0 ..< 12 {
            post(.mouseMoved, point, by: step)
            try? await Task.sleep(for: Self.step)
        }
    }

    private static func post(_ type: CGEventType, _ point: CGPoint, _ button: CGMouseButton = .left, _ time: Int = 1, by step: CGVector = .zero) {
        let event = CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: point, mouseButton: button)
        if type != .mouseMoved { event?.setIntegerValueField(.mouseEventClickState, value: Int64(time)) }
        event?.setDoubleValueField(.mouseEventDeltaX, value: step.dx)
        event?.setDoubleValueField(.mouseEventDeltaY, value: step.dy)
        event?.flags = []
        event?.post(tap: .cghidEventTap)
    }

    private static func rests() async { try? await Task.sleep(for: rest) }

    /// The person may have it again already, and then it is left where they took it.
    static func giveBack(_ before: CGPoint, from point: CGPoint) {
        let now = place
        guard abs(now.x - point.x) < 2, abs(now.y - point.y) < 2 else { return }
        CGWarpMouseCursorPosition(before)
        CGAssociateMouseAndMouseCursorPosition(1)
    }
}
