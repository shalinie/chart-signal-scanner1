# Chart Signal Scanner (iOS-friendly web app)

An offline, single-page web app that scans trading data and suggests **Buy / Sell / Hold** using:
- **SMA crossover** (default 20/50, configurable)
- **RSI (14)** with configurable overbought/oversold thresholds
- **MACD (12,26,9)** crossover

> For education only. Not financial advice.

## How to use (on iPhone)
1. Copy the folder to any web host, or simply open `index.html` directly in your mobile browser (Files app → tap the file → Share → Open in your browser).
2. In Safari, tap the **Share** icon → **Add to Home Screen** to install it like an app.
3. Prepare a CSV with headers exactly: `Date,Open,High,Low,Close,Volume`.
4. Tap **Load CSV**, choose your file, then tap **Analyze**.
5. Switch strategies or tweak parameters to see the latest signal.

## Sample data
A small `sample_data.csv` is included for testing.

## Notes
- All processing happens **on-device** in your browser. No signup. No server.
- Signals use simple technical rules and can be noisy; always combine with risk management.
