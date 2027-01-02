// The app that is worked in, and the window of it that is asked about (`Ask.swift`): what was read of it is kept here until it is
// left, and nowhere else.
import AppKit

@available(macOS 13, *)
@MainActor
final class Front {
    /// The window that is worked in, until it is left.
    private(set) var seen: Seen?
    /// What was done last, whose window may still come (`Follow.swift`).
    var led: Led?
    /// What was worked in before the app that has come in front by it: gone back to once that one is left.
    var from: Seen?
    /// That app has come, and nobody has read it yet.
    var isUnread = false
    /// The controls of it that an outline has named.
    var refs = Refs("")
    /// The control that was acted on last; none, it was keys or a command, whose own nobody knows.
    var last: Node?
    /// A page that takes long to say its words (`Pressed`).
    var slow: Node?
    /// The form that is being written; none, what was done last was by itself, or the last of one.
    var form: Form?
    /// The last of the questions, one after another.
    var asking: Task<Void, Never>?
    /// An app that is being opened.
    private var opening: Task<Void, Never>?
    /// Where the last picture that was shown was taken: a place in it can be pressed.
    private(set) var shown: Shown?
    /// What stood in it then.
    private(set) var stood: Stood?
    /// The controls of what the system shows over every app that an outline has named.
    var over = Refs("")
    /// The Dock was brought by the pointer, and is told of in every outline of the system's place until something is done elsewhere.
    var isDockTold = false
    /// Each app that is worked in, heard until its window is left.
    private var ears: [pid_t: Quiet] = [:]
    /// Which text is read: another one, or none, has another, and so has every other window there ever was: what an outline of
    /// one has named is nobody's in the next.
    private var turn = 0
    private static var turns = 0
    /// Each app that was opened by its name (`Go.swift`), whoever asked for it, and when.
    static var brought: [pid_t: ContinuousClock.Instant] = [:]
    /// How often the work went on in another app.
    private var moves = 0
    let clipboard: Paste

    init(clipboard: Paste = .shared) { self.clipboard = clipboard }

    /// Opens the app that is asked for, and takes its window as the one that is worked in. `told` once.
    func go(_ ask: GoAsk, _ told: @escaping @MainActor (Result<Data, Words>) -> Void) {
        forget()
        guard Access.reads else { return told(.failure(Words("reads"))) }
        Field.bePatient()
        let asked = turn
        opening = Task {
            do throws(Words) {
                let (app, window) = try await opened(ask)
                let looking = try await Looking(at: app, copies: .nothing, in: window)
                if asked != turn || Task.isCancelled { throw .closed }
                let root = looking.root ?? Node(app: app.processIdentifier)
                seen = Seen(turn: asked, app: app, root: root, focus: looking.focus, place: looking.place)
                refs = Refs("\(asked)")
                told(.success(try Self.written(looking.look)))
            } catch { told(.failure(error)) }
        }
    }

    /// The window that is worked in, as it looks now. None, it was left meanwhile, or cannot be seen.
    func taken() async -> Picture? {
        let asked = turn
        // What was done may have opened another window.
        let seen = try? await followed(asked)
        guard asked == turn, let seen else { return nil }
        let (app, root, isDesktop) = (seen.app, seen.root, await seen.isDesktop())
        async let standing = off { isDesktop ? nil : Stood(in: root) }
        let taking = isDesktop ? Reading.desktop(of: app, round: seen.place) : Reading.picture(of: app, at: nil, in: await off { root.frame })
        let taken = try? await taking.value
        let stands = await standing
        guard asked == turn, let taken else { return nil }
        if !isDesktop { await pictured(taken.shown.frame, asked) }
        guard asked == turn else { return nil }
        // Of another window than the one that was walked nothing is known.
        (shown, stood) = (taken.shown, root == self.seen?.root ? stands : nil)
        return taken
    }

    /// The pointer goes back, and the Dock in.
    func leavesEdge() {
        guard isDockTold else { return }
        isDockTold = false
        Rest.isOver()
    }

    func forget() {
        spend()
        leavesEdge()
        (seen, led, from, isUnread) = (nil, nil, nil, false)
        (refs, over, shown, last, slow) = (Refs(""), Refs("\(turn).over"), nil, nil, nil)
        for ear in ears.values { ear.stop() }
        ears = [:]
    }

    /// The work goes on in another window of the app, whose picture nobody has; or in one of another app, `over`, which is to be
    /// read first and has none of the names there were.
    func goes(to root: Node, of over: NSRunningApplication? = nil, _ turn: Int) async {
        let id = over?.processIdentifier ?? seen?.id ?? 0
        let focus = await off { try? Field.focus(in: id) }
        guard let last = seen, last.turn == turn else { return }
        seen = Seen(turn: turn, app: over ?? last.app, root: root, focus: focus, place: nil, moved: true)
        shown = nil
        guard let over, over != last.app else { return }
        moves += 1
        (from, led, isUnread) = (over == from?.app ? nil : last, nil, true)
        refs = Refs("\(turn).\(moves)")
    }

    /// The one who hears that app, from now until the window is left.
    func ear(of app: pid_t) -> Quiet {
        if let ear = ears[app] { return ear }
        let ear = Quiet(to: app)
        ears[app] = ear
        return ear
    }

    /// What was read is nobody's any more, nor what is still being read.
    private func spend() {
        Self.turns += 1
        turn = Self.turns
        opening?.cancel()
        opening = nil
    }

    /// The app is in front: the person may be in another by now. It has the `keys` too, but for what the pointer alone does.
    /// `works`: something is typed or pressed there next, and not only looked at.
    func toFront(_ app: NSRunningApplication, field: Bool, keys: Bool = true, works: Bool = true) async throws(Untaken) {
        if keys, await !Paste.until({ !Self.cardHasKeys }) { throw .untaken }
        if app.isActive {
            guard keys else { return }
            // It may be this one, whose window gets no keys by itself as the card goes.
            if NSApp?.isActive == true, NSApp.keyWindow == nil { NSApp.windows.first { $0.isVisible && $0.canBecomeMain }?.makeKey() }
            return
        }
        app.activate()
        // The system heeds that from an app that is in front itself, which ours is not under its window; this from any that may
        // act in others.
        let id = app.processIdentifier
        await off { _ = Node(app: id).set(kAXFrontmostAttribute, kCFBooleanTrue) }
        guard await Paste.until({ app.isActive }) else { throw .away }
        // The app in front, its field has the caret a moment later. One that tells of no field is given that moment.
        if field, await !Paste.until({ (try? await Field(of: app)) != nil }) { throw .away }
        if works { try? await Task.sleep(for: .milliseconds(150)) }
    }

    /// The card is a panel that has the keys without its app being in front: what is pressed would go to it.
    private static var cardHasKeys: Bool { NSApp?.keyWindow?.styleMask.contains(.nonactivatingPanel) == true }
}
