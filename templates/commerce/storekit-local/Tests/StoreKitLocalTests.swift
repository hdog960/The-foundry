import StoreKit
import StoreKitTest
import XCTest

final class StoreKitLocalTests: XCTestCase {
    private let productID = "com.example.foundry.storekit.fixture.overlay"

    private func makeSession() throws -> SKTestSession {
        let config = try XCTUnwrap(Bundle.main.url(forResource: "Fixture", withExtension: "storekit"))
        let session = try SKTestSession(contentsOf: config)
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        return session
    }

    private func entitlement() async -> Transaction? {
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.productID == productID,
               transaction.environment == .xcode, transaction.revocationDate == nil {
                return transaction
            }
        }
        return nil
    }

    func testPurchaseFinishRestoreAndRefund() async throws {
        let session = try makeSession()
        defer { session.clearTransactions() }

        let products = try await Product.products(for: [productID])
        let product = try XCTUnwrap(products.first)
        XCTAssertEqual(product.id, productID)
        XCTAssertEqual(product.type, .nonConsumable)
        XCTAssertFalse(product.displayPrice.isEmpty)
        let before = await entitlement()
        XCTAssertNil(before)

        let purchase = try await session.buyProduct(identifier: productID, options: [])
        XCTAssertEqual(purchase.environment, .xcode)
        XCTAssertEqual(purchase.productID, productID)
        let restoredBeforeFinish = await entitlement()
        XCTAssertEqual(restoredBeforeFinish?.id, purchase.id)

        await purchase.finish()
        // Recover a finished purchase from the store after discarding all app-owned state.
        let restoredAfterFinish = await entitlement()
        XCTAssertEqual(restoredAfterFinish?.originalID, purchase.originalID)

        let testID = try XCTUnwrap(UInt(exactly: purchase.id))
        try session.refundTransaction(identifier: testID)
        var revoked: Transaction?
        for _ in 0..<20 {
            if case .verified(let event)? = await Transaction.latest(for: productID),
               event.environment == .xcode, event.id == purchase.id, event.revocationDate != nil {
                revoked = event
                break
            }
            try await Task.sleep(nanoseconds: 200_000_000)
        }
        XCTAssertNotNil(revoked?.revocationDate)
        let afterRefund = await entitlement()
        XCTAssertNil(afterRefund)
    }

    func testDeclinedAskToBuyDoesNotGrantEntitlement() async throws {
        let session = try makeSession()
        defer { session.clearTransactions() }
        let products = try await Product.products(for: [productID])
        let product = try XCTUnwrap(products.first)

        session.askToBuyEnabled = true
        let result = try await product.purchase()
        guard case .pending = result else {
            return XCTFail("Expected an Xcode Ask to Buy purchase to be pending.")
        }
        let pending = try XCTUnwrap(session.allTransactions().first {
            $0.productIdentifier == productID && $0.pendingAskToBuyConfirmation
        })
        let beforeDecline = await entitlement()
        XCTAssertNil(beforeDecline)
        try session.declineAskToBuyTransaction(identifier: pending.identifier)
        let afterDecline = await entitlement()
        XCTAssertNil(afterDecline)
        XCTAssertFalse(session.allTransactions().contains {
            $0.identifier == pending.identifier && $0.pendingAskToBuyConfirmation
        })
    }
}
