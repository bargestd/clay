// This game's panels and menus, and how they look: the files beside this one, made in the editor's Panels window, given to the engine.
import { setScreens, type ScreenFile, type Theme } from '../kit/screens';

setScreens(Object.values(import.meta.glob<ScreenFile>('./*.screen.json', { eager: true, import: 'default' })), Object.values(import.meta.glob<Theme>('./theme.json', { eager: true, import: 'default' }))[0]);
