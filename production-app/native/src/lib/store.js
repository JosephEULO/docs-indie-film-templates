// Where the sign-in token is kept. On the web that is the same place the web app uses; on a phone it is the system's secure store.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY = 'ifc_prod_token';
const web = Platform.OS === 'web';
export async function readToken() { try { return web ? window.localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY); } catch { return null; } }
export async function writeToken(t) {
  try {
    if (web) t ? window.localStorage.setItem(KEY, t) : window.localStorage.removeItem(KEY);
    else if (t) await SecureStore.setItemAsync(KEY, t); else await SecureStore.deleteItemAsync(KEY);
  } catch { /* private window */ }
}
