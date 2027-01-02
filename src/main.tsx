import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles-v13.css';
import './styles-story.css';
import './styles-story-player.css';
import './styles-story-align.css';
import './styles-ensemble.css';
import './styles-paper.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
