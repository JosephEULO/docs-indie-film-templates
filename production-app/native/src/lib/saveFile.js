// Hands someone a file: the share sheet on an iPhone or iPad, a folder of their choosing on Android. `text` is words, or the bytes of a file.
import { Platform, Share } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';

export async function saveFile(name, text, type = 'text/csv') {
  if (Platform.OS === 'android') {
    let to; try { to = await Directory.pickDirectoryAsync(); } catch { return ''; }   // they changed their mind
    to.createFile(name, type).write(text); return 'Saved.';
  }
  const f = new File(Paths.cache, name); f.create({ overwrite: true }); f.write(text); await Share.share({ url: f.uri }); return '';
}
