// Which window is worked in after something was done, and which one is pictured and scrolled: without an app.
import CoreGraphics
import Foundation
import Testing
@testable import ComputerUse

struct FollowTests {
    private func before(_ at: String, front: String?, quiet: Bool = false) -> Before<String> {
        Before(at: at, front: front, all: ["one", "two"], quiet: quiet)
    }

    /// The desktop is no window of the Finder's, and a new one comes over it.
    @Test func aWindowThatComesIsWorkedInNext() {
        #expect(before("desktop", front: "desktop").next(now: "new", gone: false) == "new")
        #expect(before("one", front: "one").next(now: "two", gone: false) == "two")
        #expect(before("one", front: "one").next(now: "one", gone: false) == nil)
        #expect(before("one", front: "one").next(now: nil, gone: false) == nil)
    }

    @Test func theOneUnderAWindowThatIsShutIsWorkedInNext() {
        for quiet in [false, true] { #expect(before("one", front: "one", quiet: quiet).next(now: "two", gone: true) == "two") }
        #expect(before("one", front: "one").next(now: nil, gone: true) == nil)
    }

    @Test func whereThePersonIsOrGoesThemselfNobodyFollows() {
        // They were in the other window all the while.
        #expect(before("one", front: "two").next(now: "two", gone: false) == nil)
        // They are elsewhere, and come back to one there was.
        #expect(before("one", front: "one", quiet: true).next(now: "two", gone: false) == nil)
        #expect(before("one", front: "one", quiet: true).next(now: "new", gone: false) == "new")
    }

    @Test func anotherAppIsFollowedOnlyWhereItCameByWhatWasDone() {
        let (old, new) = (Window(id: 1, owner: 9, layer: 0, frame: .zero), Window(id: 2, owner: 9, layer: 0, frame: .zero))
        var others = Others(app: 5, windows: [1], running: [], touches: 3)
        #expect(others.next(front: 9, [new, old], from: nil, touches: 4) == 9)
        // The person pressed something, and may have gone there: that window stood before.
        #expect(others.next(front: 9, [old, new], from: nil, touches: 4) == nil)
        #expect(others.next(front: 9, [old], from: nil, touches: 3) == 9)
        #expect(others.next(front: 9, [old], from: 9, touches: 4) == 9)
        for stays in [nil, 5, getpid()] { #expect(others.next(front: stays, [new], from: nil, touches: 3) == nil) }
        // It was in front before, and a control of an app behind it was pressed.
        others.front = 9
        #expect(others.next(front: 9, [old], from: nil, touches: 3) == nil && others.next(front: 9, [new, old], from: nil, touches: 3) == 9)
        others.front = 5
        // Away from the talk they may swipe to another app with no click at all.
        others.isQuiet = true
        #expect(others.next(front: 9, [new, old], from: nil, touches: 3) == 9 && others.next(front: 9, [old], from: 9, touches: 4) == 9)
        #expect(others.next(front: 9, [new, old], from: nil, touches: 4) == nil && others.next(front: 9, [old], from: nil, touches: 3) == nil)
    }

    /// Opened by its name it has a hold of its own, and the talk that did something before it stays where it was.
    @Test func anAppThatWasOpenedByItsNameIsOfNoAct() {
        let led = Led(before: Before(at: Node(app: 1), front: nil, all: [], quiet: false))
        #expect(led.isBy(nil) && led.isBy(led.since - .seconds(1)) && !led.isBy(led.since + .seconds(1)))
    }

    @MainActor @Test func aNameOfOneLookIsNobodysInTheNext() {
        let paste = Paste(on: .withUniqueName(), press: { _ in }, touches: { 0 })
        var epochs = Set<String>()
        for _ in 0 ..< 3 {
            let front = Front(clipboard: paste)
            front.forget()
            front.over.begin()
            epochs.insert(front.over.epoch)
        }
        #expect(epochs.count == 3)
    }
}

struct SightTests {
    private let all = CGRect(x: 0, y: 0, width: 1600, height: 900)
    private func window(_ id: UInt32, of owner: pid_t, _ frame: CGRect) -> Window { Window(id: id, owner: owner, layer: 0, frame: frame) }

    @Test func thePictureIsOfTheWindowThatIsMeantAndNotOfOneOverItsMiddle() {
        let (over, meant) = (window(1, of: 5, CGRect(x: 600, y: 300, width: 400, height: 300)), window(2, of: 5, all))
        #expect(Shot.window(among: [over, meant], field: nil, window: all)?.id == 2)
        #expect(Shot.window(among: [over, meant], field: CGRect(x: 610, y: 310, width: 20, height: 20), window: all)?.id == 1)
        #expect(Shot.window(among: [over], field: nil, window: all)?.id == 1)
    }

    @Test func aMenuIsSeenWithTheWindowItIsOpenOver() {
        let menu = Int(CGWindowLevelForKey(.popUpMenuWindow))
        let on = { (id: UInt32, owner: pid_t, layer: Int, x: CGFloat) in
            Window(id: id, owner: owner, layer: layer, frame: CGRect(x: x, y: 0, width: 100, height: 100))
        }
        let one = on(1, 5, 0, 0)
        // Its own, wherever it hangs; one of a program that draws a part of it; not one of another app, nor one elsewhere.
        let all = [on(2, 5, menu, 150), on(3, 6, menu, 90), on(4, 7, menu, 90), on(5, 6, menu, 300), one, on(6, 7, 0, 20)]
        #expect(Window.menus(of: 5, among: all).map(\.id) == [2, 3])
    }

    @Test func theDesktopIsPicturedWithNoWindowOfAnyApp() {
        let (icons, wall) = (Int(CGWindowLevelForKey(.desktopIconWindow)), Int(CGWindowLevelForKey(.desktopWindow)))
        let next = all.offsetBy(dx: 1600, dy: 0)
        let on = { (id: UInt32, owner: pid_t, layer: Int, frame: CGRect) in Window(id: id, owner: owner, layer: layer, frame: frame) }
        let shown = [
            on(1, 7, 0, all), on(2, 5, 0, all), on(3, 5, icons, next), on(4, 5, icons, all), on(5, 8, icons, all), on(6, 9, wall, all), on(7, 9, wall, next),
        ]
        #expect(Shot.icons(of: 5, among: shown, round: nil)?.id == 4)
        let there = Shot.icons(of: 5, among: shown, round: CGRect(x: 1700, y: 10, width: 10, height: 10))
        #expect(there?.id == 3 && there.map { Shot.behind($0, among: shown).map(\.id) } == [7])
        #expect(Shot.icons(of: 7, among: shown, round: nil) == nil)
    }

    /// The card stands in the lower right corner.
    @Test func theWheelTurnsWhereNothingLiesOverThePane() {
        let card = window(1, of: 9, CGRect(x: 700, y: 300, width: 900, height: 600))
        #expect(Pane.open(all, of: 5, among: [window(2, of: 5, all)]) == CGPoint(x: 800, y: 450))
        #expect(Pane.open(all, of: 5, among: [card, window(2, of: 5, all)]) == CGPoint(x: 400, y: 450))
        #expect(Pane.open(all, of: 5, among: [window(1, of: 9, all), window(2, of: 5, all)]) == nil)
        #expect(Pane.open(all, of: 5, among: []) == CGPoint(x: 800, y: 450))
        // The Dock's clear one, and the card.
        #expect(!Pane.takesWheel(Window(id: 3, owner: 7, layer: 20, frame: all)))
        #expect(Pane.takesWheel(Window(id: 3, owner: getpid(), layer: 101, frame: all)))
    }
}
