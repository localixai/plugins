// What is said of the place the person is at, and where a window stands.
import AppKit
import Testing
@testable import ComputerUse

@Suite @MainActor struct LookTests {
    @available(macOS 13, *)
    @Test func whatIsChosenInATerminalIsReadAndNeverPutRight() {
        var look = Look(window: "", spot: .init(app: .init(.current)))
        look.chosen("ls -la", mute: true)
        #expect(look.spot.chosen.text == "ls -la" && !look.spot.chosen.editable && look.text.isEmpty)
        look.chosen("teh cat", mute: false)
        #expect(look.spot.chosen.editable && look.text == "teh cat")
    }

    @Test func theWindowInFrontOfAnAppsOthersIsWhereItStands() {
        let place = CGRect(x: 1, y: 2, width: 3, height: 4)
        let all = [
            Window(id: 1, owner: 7, layer: 25, frame: .zero), Window(id: 2, owner: 8, layer: 0, frame: .zero),
            Window(id: 3, owner: 7, layer: 0, frame: .zero, isClear: true), Window(id: 4, owner: 7, layer: 0, frame: place),
            Window(id: 5, owner: 7, layer: 0, frame: .zero),
        ]
        #expect(Window.front(of: 7, among: all) == place)
        #expect(Window.front(of: 9, among: all) == nil)
    }
}
