import { render } from 'preact';
import { App } from './ui/App';
import '@fontsource-variable/outfit';
import '@fontsource/silkscreen/latin-400.css';
import './ui/style.css';

render(<App />, document.getElementById('app')!);
