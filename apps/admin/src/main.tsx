import { createRoot } from 'react-dom/client';
import '@zyro/config/fonts';
import '@zyro/config/theme.css';
import '@zyro/ui/styles.css';
import './styles.css';
import { App } from './app/App';
createRoot(document.getElementById('root')!).render(<App/>);
