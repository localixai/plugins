// What is done in what the system shows over every app (`Bar.swift`): an icon pressed and what it opened, that closed again, a
// picture of it, the Dock brought (`Edge.swift`) and an item of it pressed. Whose it is hears of it, and no app comes in front for
// it, nor does any window take its keys: what is open there shuts by that.
import AppKit

/// The answer to `picture`: a JPEG in base64, and its size.
struct Pictured: Encodable, Sendable {
    let data: String
    let width, height: Int

    init(_ picture: Picture) {
        (data, width, height) = (picture.data.base64EncodedString(), picture.shown.width, picture.shown.height)
    }
}

@available(macOS 13, *)
extension Front {
    private static let shut = Words("nothing of the system's is open: press an icon of the menu bar first")

    /// What opens there lies over the person's work: with them in another app it is done once they have said so.
    func overAll(_ ask: ActAsk, _ seen: Seen, _ quiet: Bool) async throws(Words) -> String? {
        guard !quiet || seen.app.isActive else { throw Words("away: the person is in another app, and this would open over it") }
        if ask.op == "hover", ask.ref == nil, let edge = ask.value.flatMap(Edge.init) { return await rest(at: edge, seen) }
        guard let ref = ask.ref else { throw Words("to \(ask.op.first(20)) a control, its ref is needed") }
        let (node, turn) = (try over.node(ref, ask.epoch), seen.turn)
        let owner = await off { node.owner }
        guard let app = NSRunningApplication(processIdentifier: owner), !Field.secret(app) else { throw Words("stale: the control is gone") }
        let stands = { @MainActor @Sendable [weak self] () async throws(Words) in
            guard self?.seen?.turn == turn else { throw .closed }
        }
        let hand = Hand(app: owner, clipboard: clipboard, behind: { false }, front: stands, inSight: stands)
        let (refs, owners) = (over, Bar.owners())
        let (isIcon, isDocked) = await off { (node.node(kAXParentAttribute)?.string(kAXRoleAttribute) == kAXMenuBarRole, Dock.holds(node)) }
        let opened = isDocked ? await off { Dock.app(of: node) } : nil
        if let why = opened?.refusal { throw why }
        let was = isIcon ? await Self.open(owners) : []
        return try await settled(owner, hand) { hand throws(Words) in
            let adds = try await self.act(ask, on: ref, of: refs, hand)
            // What an icon shows may be another's, who comes with it a moment later: the notices of the clock.
            if isIcon { _ = await Paste.until(within: Self.shows) { await Self.open(owners) != was } }
            if isDocked, ask.op == "context" { _ = await Paste.until(within: Self.shows) { await off { Dock()?.menu != nil } } }
            // What was opened by it stays out by itself: a menu, a folder, an app.
            if isDocked, ask.op != "hover" { Rest.isOver() }
            if let opened, ask.op == "click" { return "It opens as by a person: `open \(opened.names[0])` to work in it." }
            return adds
        }
    }

    /// So long an icon may take to open or shut what it has.
    private static let shows = Duration.seconds(1)

    private static func open(_ owners: [Bar.Owner]) async -> [pid_t] {
        await off {
            var refs = Refs("")
            return Bar(owners, &refs).open
        }
    }

    /// Escape, which shuts what is open there. How many keys were pressed.
    func overAll(_ ask: KeysAsk, _ seen: Seen) async throws(Words) -> Int {
        let (chords, owners) = (try ask.chords(), Bar.owners())
        guard let escape = Chord("Escape"), chords.allSatisfy({ $0 == escape }) else {
            throw Words("only Escape is pressed here, which shuts what is open: any other key goes to the app")
        }
        // A menu of the Dock hears no key that is sent to it.
        if await off({ Dock()?.menu?.perform(kAXCancelAction) }) == true {
            _ = await Paste.until(within: Self.shows) { await off { Dock()?.menu == nil } }
            return chords.count
        }
        let now = await Self.open(owners)
        let open = owners.filter { now.contains($0.id) }
        guard let last = open.last else { throw Self.shut }
        let ear = ear(of: last.id)
        await ear.begins()
        defer { ear.ends() }
        await off {
            // The notices heed no key: the clock that shows them puts them away.
            for owner in open where !(owner.isNotices && Bar.clock(of: owners)?.perform(kAXPressAction) == true) { escape.press(in: owner.id) }
        }
        _ = await Paste.until(within: Self.shows) { await Self.open(owners).isEmpty }
        await ear.settled()
        return chords.count
    }

    /// Of the one that is open in front.
    func picture(of owners: [Bar.Owner]) async throws(Words) -> Pictured {
        guard Access.sees, #available(macOS 14, *) else { throw Words("sees") }
        let open = await Self.open(owners)
        let window = await off { Window.shown().first { open.contains($0.owner) && Bar.isOver($0) } }
        guard let window else { throw Self.shut }
        guard let shot = try? await Shot.taken(of: window) else { throw Words("unseen") }
        return Pictured(shot)
    }
}
