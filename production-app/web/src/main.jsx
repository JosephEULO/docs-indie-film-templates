import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';
import { ToastProvider } from './ui.jsx';

createRoot(document.getElementById('root')).render(<ToastProvider><App /></ToastProvider>);
