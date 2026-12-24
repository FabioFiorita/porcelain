#if SWIFT_PACKAGE
import Testing
@testable import CodeSelection

@MainActor
struct CodeSelectionTests {
  @Test func firstTapPublishesOneSourceLineImmediately() {
    let state = CodeState()
    let range = state.choose(nil, 7, reset: false)
    #expect(range == ReviewSelection(side: nil, startLine: 7, endLine: 7))
    #expect(state.selection == range)
  }

  @Test func rapidTapsExtendFromTheOriginalAnchorInEitherDirection() {
    let state = CodeState()
    _ = state.choose("additions", 7, reset: false)
    #expect(state.choose("additions", 10, reset: false) == ReviewSelection(side: "additions", startLine: 7, endLine: 10))
    #expect(state.choose("additions", 4, reset: false) == ReviewSelection(side: "additions", startLine: 4, endLine: 7))
    #expect(state.choose("additions", 7, reset: false) == ReviewSelection(side: "additions", startLine: 7, endLine: 7))
  }

  @Test func oppositeDiffSideStartsItsOwnRange() {
    let state = CodeState()
    _ = state.choose("deletions", 30, reset: false)
    #expect(state.choose("additions", 8, reset: false) == ReviewSelection(side: "additions", startLine: 8, endLine: 8))
    #expect(state.choose("additions", 9, reset: false) == ReviewSelection(side: "additions", startLine: 8, endLine: 9))
  }

  @Test func clearAndBridgeEcho() {
    let state = CodeState()
    _ = state.choose(nil, 7, reset: false)
    state.select("{\"startLine\":7,\"endLine\":7}")
    #expect(state.choose(nil, 9, reset: false).startLine == 7)
    state.select("")
    #expect(state.selection == nil)
    #expect(state.choose(nil, 20, reset: false) == ReviewSelection(side: nil, startLine: 20, endLine: 20))
    #expect(state.choose(nil, 22, reset: true) == ReviewSelection(side: nil, startLine: 22, endLine: 22))
  }

  @Test func delayedEchoFromThePreviousSideKeepsTheNativeAnchor() {
    let state = CodeState()
    _ = state.choose("deletions", 30, reset: false)
    _ = state.choose("additions", 8, reset: false)
    state.select("{\"side\":\"deletions\",\"startLine\":30,\"endLine\":30}")
    #expect(state.choose("additions", 9, reset: false) == ReviewSelection(side: "additions", startLine: 8, endLine: 9))
  }

  @Test func highlightingRefreshKeepsTheSourceAnchor() {
    let state = CodeState()
    state.decode("[{\"id\":\"7\",\"text\":\"let ready = true\",\"newLine\":7},{\"id\":\"9\",\"text\":\"return ready\",\"newLine\":9}]")
    _ = state.choose(nil, 7, reset: false)
    state.decode("[{\"id\":\"7\",\"text\":\"let ready = true\",\"newLine\":7,\"tokens\":[{\"text\":\"let ready = true\",\"color\":255}]},{\"id\":\"9\",\"text\":\"return ready\",\"newLine\":9}]")
    #expect(state.choose(nil, 9, reset: false) == ReviewSelection(side: nil, startLine: 7, endLine: 9))
    // A changed source still ends the old anchor, even if its line numbers match.
    state.decode("[{\"id\":\"7\",\"text\":\"let ready = false\",\"newLine\":7},{\"id\":\"9\",\"text\":\"return ready\",\"newLine\":9}]")
    #expect(state.choose(nil, 9, reset: false) == ReviewSelection(side: nil, startLine: 9, endLine: 9))
  }

  @Test func contextUsesTheActiveSourceSideAndItsActualLineNumber() {
    let state = CodeState()
    let context = CodeLine(id: "context", text: "return ready", oldLine: 9, newLine: 6, kind: "context", tokens: nil)
    let added = CodeLine(id: "added", text: "let ready = true", oldLine: nil, newLine: 8, kind: "added", tokens: nil)
    _ = state.choose("deletions", 7, reset: false)
    #expect(state.location(context)?.side == "deletions")
    #expect(state.location(context)?.line == 9)
    #expect(added.location(preferredSide: "deletions")?.side == "additions")
    _ = state.choose("additions", 8, reset: false)
    state.select("{\"side\":\"deletions\",\"startLine\":7,\"endLine\":7}")
    #expect(state.location(context)?.side == "additions")
    #expect(state.location(context)?.line == 6)
    #expect(context.location(preferredSide: "deletions")?.line == 9)
  }

  @Test func onlyTheLinesThatCanBeTheWidestAreMeasured() {
    let plain = (1...2_000).map { CodeLine(id: "\($0)", text: String(repeating: "x", count: $0 % 90), newLine: $0) }
    let longest = CodeLine(id: "longest", text: String(repeating: "y", count: 91), newLine: 2_001)
    let wide = CodeLine(id: "wide", text: String(repeating: "界", count: 60), newLine: 2_002)
    let tabbed = CodeLine(id: "tabbed", text: String(repeating: "\t", count: 30), newLine: 2_003)
    let gap = CodeLine(id: "gap", text: "Show 25 unchanged lines", kind: "gap")
    let state = CodeState()
    #expect(state.widestCandidates.isEmpty)
    let measured = CodeLine.widestCandidates(plain + [longest, wide, tabbed, gap]).map(\.id)
    #expect(Set(measured) == ["longest", "wide", "tabbed", "gap"])
  }

  @Test func manySeparatorsDoNotHideAWiderPlainLine() {
    let separators = (1...100).map { CodeLine(id: "separator-\($0)", text: "// " + String(repeating: "─", count: 60), newLine: $0) }
    let code = CodeLine(id: "code", text: String(repeating: "x", count: 120), newLine: 101)
    #expect(CodeLine.widestCandidates(separators + [code]).contains { $0.id == "code" })
    #expect(CodeLine.widestCandidates(separators + [code]).count == 17)
  }
}
#endif
