// Print, or save as a PDF, through the phone's own print sheet.
import * as Print from 'expo-print';
export const printPage = (html) => Print.printAsync({ html }).catch((e) => { if (!/cancel|did not complete/i.test(String(e?.message))) throw e; });
