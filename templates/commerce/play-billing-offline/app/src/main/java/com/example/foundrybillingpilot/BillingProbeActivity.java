package com.example.foundrybillingpilot;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import java.util.concurrent.atomic.AtomicInteger;

public final class BillingProbeActivity extends Activity {
    private static final String TAG = "FoundryBillingProbe";
    private final AtomicInteger purchaseCallbacks = new AtomicInteger();
    private BillingClient billing;
    private TextView status;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        status = new TextView(this);
        status.setText("Checking Play Billing availability");
        setContentView(status);
        billing = BillingClient.newBuilder(this)
                .setListener((result, purchases) -> {
                    purchaseCallbacks.incrementAndGet();
                    Log.w(TAG, "Unexpected purchase callback in connection-only fixture");
                })
                .enablePendingPurchases(PendingPurchasesParams.newBuilder()
                        .enableOneTimeProducts().build())
                .build();
        billing.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                int response = result.getResponseCode();
                boolean ready = billing.isReady();
                String observation = "setupResponse=" + response
                        + " ready=" + ready
                        + " purchaseCallbacks=" + purchaseCallbacks.get();
                Log.i(TAG, observation);
                runOnUiThread(() -> status.setText(observation));
            }

            @Override
            public void onBillingServiceDisconnected() {
                Log.i(TAG, "disconnected");
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (billing != null) billing.endConnection();
        super.onDestroy();
    }
}
