// A finished web page shown inside the app, to look at and nothing else: no scripts run in it and its links don't lead anywhere.
import { WebView } from 'react-native-webview';

export default function HtmlPage({ html, label, style }) {
  return <WebView accessibilityLabel={label} source={{ html }} originWhitelist={['*']} javaScriptEnabled={false} domStorageEnabled={false} setSupportMultipleWindows={false} onShouldStartLoadWithRequest={(r) => /^(about:|data:)/.test(r.url)} style={[{ flex: 1, backgroundColor: 'transparent' }, style]} />;
}
