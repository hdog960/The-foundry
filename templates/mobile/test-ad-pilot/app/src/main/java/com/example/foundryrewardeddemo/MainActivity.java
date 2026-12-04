package com.example.foundryrewardeddemo;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError;
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAdEventCallback;
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;
import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAd;
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback;

public final class MainActivity extends Activity {
    private static final String TAG = "FoundryNextAds";
    private static final String REWARDED_DEMO_UNIT = "ca-app-pub-3940256099942544/5224354917";

    private TextView status;
    private Button load;
    private Button show;
    private RewardedAd loadedAd;
    private int callbacks;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        var layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        status = new TextView(this);
        status.setGravity(Gravity.CENTER);
        status.setTextSize(18);
        load = new Button(this);
        load.setText("Load test ad");
        load.setEnabled(false);
        load.setOnClickListener(view -> loadDemo());
        show = new Button(this);
        show.setText("Play test ad");
        show.setEnabled(false);
        show.setOnClickListener(view -> showDemo());
        layout.addView(status);
        layout.addView(load);
        layout.addView(show);
        setContentView(layout);

        record("SDK_INITIALIZING");
        new Thread(() -> MobileAds.initialize(this, new InitializationConfig.Builder("ca-app-pub-3940256099942544~3347511713").build(), initialization -> runOnUiThread(() -> {
            record("SDK_INITIALIZED androidSdk=" + MobileAds.getVersion());
            load.setEnabled(true);
        })), "demo-sdk-initialization").start();
    }

    private void loadDemo() {
        load.setEnabled(false);
        record("LOAD_REQUESTED publicRewardedTestUnit");
        RewardedAd.load(new AdRequest.Builder(REWARDED_DEMO_UNIT).build(), new AdLoadCallback<RewardedAd>() {
            @Override
            public void onAdLoaded(RewardedAd ad) {
                loadedAd = ad;
                record("AD_LOADED");
                runOnUiThread(() -> show.setEnabled(true));
            }

            @Override
            public void onAdFailedToLoad(LoadAdError error) {
                record("LOAD_FAILED domain=google-mobile-ads-next-gen code=" + error.getCode());
                runOnUiThread(() -> load.setEnabled(true));
            }
        });
    }

    private void showDemo() {
        if (loadedAd == null) return;
        RewardedAd ad = loadedAd;
        loadedAd = null;
        show.setEnabled(false);
        record("SHOW_REQUESTED");
        ad.setAdEventCallback(new RewardedAdEventCallback() {
            @Override
            public void onAdShowedFullScreenContent() {
                record("AD_SHOWN");
            }

            @Override
            public void onAdImpression() {
                record("DEMO_IMPRESSION");
            }

            @Override
            public void onAdDismissedFullScreenContent() {
                record("AD_DISMISSED earnedCallbackCount=" + callbacks);
            }

            @Override
            public void onAdFailedToShowFullScreenContent(FullScreenContentError error) {
                record("SHOW_FAILED domain=google-mobile-ads-next-gen code=" + error.getCode());
            }
        });
        // Observe the SDK callback only. This fixture has no player state or reward authority.
        ad.show(this, reward -> record("SDK_REWARD_CALLBACK count=" + (++callbacks) + " amount=" + reward.getAmount()));
    }

    private void record(String event) {
        Log.i(TAG, event);
        runOnUiThread(() -> status.setText(event));
    }
}
