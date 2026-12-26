# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path
import shutil

def _find_node_binary() -> str:
    exe_name = 'node.exe' if Path.home().drive else 'node'
    portable = Path.home() / '.local' / 'node' / exe_name
    if portable.exists():
        return str(portable)
    found = shutil.which('node')
    if found:
        return found
    raise FileNotFoundError(
        'Could not locate Node.js executable. Install Node.js or place portable node at ~/.local/node/.'
    )

datas = [
    ('frontend/dist', 'frontend_dist'),
    ('backend/dem_bridge/extract_dem.cjs', 'dem_bridge'),
    ('backend/dem_bridge/package.json', 'dem_bridge'),
    ('backend/dem_bridge/node_modules', 'dem_bridge/node_modules'),
]

binaries = [
    (_find_node_binary(), 'node_bin'),
]

hiddenimports = [
    'uvicorn.logging',
    'uvicorn.loops',
    'uvicorn.loops.auto',
    'uvicorn.protocols',
    'uvicorn.protocols.http',
    'uvicorn.protocols.http.auto',
    'uvicorn.protocols.http.h11_impl',
    'uvicorn.protocols.websockets',
    'uvicorn.protocols.websockets.auto',
    'uvicorn.lifespan',
    'uvicorn.lifespan.on',
    'sqlalchemy.dialects.sqlite',
    'multipart',
    'python_multipart',
]

a = Analysis(
    ['launcher.py'],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        'pandas',
        'pyarrow',
        'polars',
        'numpy',
        'demoparser2',
        'pytest',
        'httpx',
        'tkinter',
    ],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='CS2ReplayCoach',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
