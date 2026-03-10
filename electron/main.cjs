/**
 * Electron Main Process — Odiyan: The Last Blood
 * Right Solutions A.I
 *
 * CommonJS module (.cjs) — required because the root package.json
 * has "type":"module" which is NOT supported by Electron's main process.
 */

const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');

// Keep a global reference so it isn't garbage collected
let mainWindow = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1366,
        height: 768,
        minWidth: 960,
        minHeight: 540,
        title: 'Odiyan: The Last Blood',
        icon: path.join(__dirname, '..', 'public', 'icon.ico'),
        backgroundColor: '#000000',
        show: false,   // show after ready-to-show to avoid flash
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: true,
        },
    });

    // Load the built Vite output
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);

    // Show window only when fully loaded (avoids white flash)
    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
        // Start fullscreen for the best gaming experience
        mainWindow.maximize();
    });

    // Open external links in system browser, not Electron
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

// Remove default menu bar (looks cleaner for a game)
Menu.setApplicationMenu(null);

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    // On macOS it's common to keep the app running — on Windows/Linux quit
    if (process.platform !== 'darwin') app.quit();
});

// Security: prevent new windows from opening
app.on('web-contents-created', (_event, contents) => {
    contents.on('new-window', (event) => event.preventDefault());
});
