// In a browser: a frame with everything switched off in it. See HtmlPage.jsx.
import { createElement } from 'react';
import { View } from 'react-native';

export default function HtmlPage({ html, label, style }) { return <View style={[{ flex: 1 }, style]}>{createElement('iframe', { srcDoc: html, title: label, sandbox: '', style: { width: '100%', height: '100%', border: 0, display: 'block' } })}</View>; }
