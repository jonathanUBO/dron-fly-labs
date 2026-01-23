import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import * as Cesium from 'cesium';
import { Viewer, Entity, PolylineGraphics, CylinderGraphics, BillboardGraphics, Scene, ImageryLayer } from 'resium';
import { Plane, Camera as CameraIcon, Play, Settings, ChevronRight, Activity, Info, RefreshCw, Square, Search, AlertTriangle, Lock, Unlock, Database, Battery, Layers, Maximize, Upload } from 'lucide-react';
import clsx from 'clsx';
import shp from 'shpjs';

// --- Cesium Configuration ---
// IMPORTANTE: Inserta tu Token de Cesium Ion en un archivo .env como VITE_CESIUM_ION_TOKEN
// Puedes obtener uno gratis en: https://ion.cesium.com/
Cesium.Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN || '';

// --- Types ---

interface Camera {
    name: string;
    sensorWidth: number;
    focalLength: number;
    imageWidthPx: number;
    imageHeightPx: number;
    image?: string;
    scale?: number;
    type?: 'rotatory' | 'fixed';
}

interface MissionParams {
    altitude: number;
    frontOverlap: number;
    sideOverlap: number;
    speed: number;
    gridAngle: number;
    areaWidth: number;
    areaHeight: number;
    imageryProvider?: Cesium.ImageryProvider;
}

interface FlightMetrics {
    gsd: number;
    flightTime: number;
    totalPhotos: number;
    coverageArea: number;
    memoryNeeded: number;
}

// --- Constants ---

const CAMERAS: Camera[] = [
    { name: 'DJI Mavic 3', sensorWidth: 17.3, focalLength: 12.29, imageWidthPx: 5280, imageHeightPx: 3956, image: '/drone_v3.png', scale: 0.15, type: 'rotatory' },
    { name: 'Phantom 4 Pro', sensorWidth: 13.2, focalLength: 8.8, imageWidthPx: 5472, imageHeightPx: 3648, image: '/drone_v3.png', scale: 0.15, type: 'rotatory' },
    { name: 'Sony A7R IV (35mm)', sensorWidth: 35.6, focalLength: 35, imageWidthPx: 9504, imageHeightPx: 6336, image: '/drone_v3.png', scale: 0.15, type: 'rotatory' },
    { name: 'DJI Matrice 350 RTK', sensorWidth: 17.3, focalLength: 13.5, imageWidthPx: 5280, imageHeightPx: 3956, image: '/drone_v3.png', scale: 0.2, type: 'rotatory' },
    { name: 'senseFly eBee X', sensorWidth: 13.2, focalLength: 8.8, imageWidthPx: 5472, imageHeightPx: 3648, image: '/drone_v3.png', scale: 0.25, type: 'fixed' },
    { name: 'WingtraOne GEN II', sensorWidth: 35.9, focalLength: 35, imageWidthPx: 7952, imageHeightPx: 5304, image: '/drone_v3.png', scale: 0.25, type: 'fixed' },
];

const MAX_FLIGHT_TIME = 25;

const IMAGERY_PROVIDERS = [
    { id: 'sat', name: 'Cesium Sat', url: 'ion', thumb: 'https://assets.cesium.com/1/endpoint/2.png', relief: true },
    { id: 'google_hd', name: 'Google HD', url: 'google', thumb: 'https://www.gstatic.com/images/branding/googlelogo/2x/googlelogo_color_92x30dp.png', relief: true },
    { id: 'world', name: 'Esri Satellite', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', thumb: 'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/4/5/9', relief: true },
    { id: 'streets', name: 'Esri Streets', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', thumb: 'https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/4/5/9', relief: false },
    { id: 'topo', name: 'Esri Topography', url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', thumb: 'https://services.arcgisonline.com/arcgis/rest/services/World_Topo_Map/MapServer/tile/4/5/9', relief: true },
    { id: 'osm', name: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', thumb: 'https://tile.openstreetmap.org/4/9/5.png', relief: false },
    { id: 'dark', name: 'Dark Matter', url: 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', thumb: 'https://a.basemaps.cartocdn.com/dark_all/4/9/5.png', relief: false },
    { id: 'light', name: 'Positron', url: 'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png', thumb: 'https://a.basemaps.cartocdn.com/light_all/4/9/5.png', relief: false },
    { id: 'voyager', name: 'Voyager', url: 'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', thumb: 'https://a.basemaps.cartocdn.com/rastertiles/voyager/4/9/5.png', relief: false },
];

// --- Utilities & Logic ---

const getFootprint = (camera: Camera, altitude: number) => {
    const sensorHeight = camera.sensorWidth * (camera.imageHeightPx / camera.imageWidthPx);
    const width = (altitude * camera.sensorWidth) / camera.focalLength;
    const height = (altitude * sensorHeight) / camera.focalLength;
    return { width, height };
};

// --- Component: ControlPanel ---

interface ControlPanelProps {
    camera: Camera;
    setCamera: (c: Camera) => void;
    mission: MissionParams;
    setMission: (m: MissionParams) => void;
    onSimulate: () => void;
    onStop: () => void;
    isSimulating: boolean;
    crashed: boolean;
    onSearch: (q: string) => void;
    locationLocked: boolean;
    onToggleLock: () => void;
    is3D: boolean;
    onToggleView: () => void;
    flightTime: number;
    onFileUpload: (file: File) => void;
}

function ControlPanel({
    camera, setCamera, mission, setMission, onSimulate, onStop, isSimulating, crashed, onSearch, locationLocked, onToggleLock, is3D, onToggleView, flightTime, onFileUpload
}: ControlPanelProps) {
    const [searchQuery, setSearchQuery] = useState('');

    const handleCameraChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const selected = CAMERAS.find(c => c.name === e.target.value);
        if (selected) setCamera(selected);
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        onSearch(searchQuery);
    };

    const isMissionTooLong = flightTime > MAX_FLIGHT_TIME;

    return (
        <div className="absolute left-6 top-6 bottom-6 w-96 flex flex-col z-10 pointer-events-none">
            <div className="glass-panel-heavy rounded-2xl p-4 mb-3 pointer-events-auto">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
                        <Plane className="w-6 h-6 text-cyan-400" />
                    </div>
                    <div className="flex-1">
                        <div className="flex justify-between items-start">
                            <div>
                                <h1 className="text-xl font-bold tracking-tight text-white/90">DronFlyLabs</h1>
                                <p className="text-[9px] text-cyan-400 font-medium tracking-tight opacity-70">Desarrollado por Jonathan Ruiz Apablaza</p>
                            </div>
                            <div className="flex gap-1">
                                <button
                                    onClick={onToggleView}
                                    className={clsx(
                                        "p-1.5 rounded-lg border transition-all",
                                        is3D
                                            ? "bg-purple-500/20 border-purple-500/50 text-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.3)]"
                                            : "bg-blue-500/20 border-blue-500/50 text-blue-400"
                                    )}
                                    title={is3D ? "Modo 3D (Relieve)" : "Modo 2D (Plano)"}
                                >
                                    <Layers className="w-4 h-4" />
                                </button>
                                <button
                                    onClick={onToggleLock}
                                    className={clsx(
                                        "p-1.5 rounded-lg border transition-all",
                                        locationLocked
                                            ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-400"
                                            : "bg-amber-500/20 border-amber-500/50 text-amber-400 animate-pulse"
                                    )}
                                >
                                    {locationLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className={clsx("w-2 h-2 rounded-full", crashed ? "bg-red-500 animate-ping" : "bg-cyan-500 animate-pulse")}></span>
                            <p className={clsx("text-[10px] uppercase tracking-widest font-semibold", crashed ? "text-red-400" : "text-cyan-300")}>
                                {crashed ? "¡ALERTA DE COLISIÓN!" : locationLocked ? "Sistema En Línea" : "Acomodando Terreno..."}
                            </p>
                        </div>
                    </div>
                </div>

                <form onSubmit={handleSearch} className="relative">
                    <input
                        type="text"
                        placeholder="Buscar ubicación..."
                        className="w-full bg-slate-950/60 border border-slate-700/50 rounded-lg py-2 pl-9 pr-3 text-sm focus:outline-none focus:border-cyan-500/50 text-white placeholder-slate-500"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                    />
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                </form>
            </div>

            <div className="glass-panel rounded-2xl flex-1 overflow-y-auto pointer-events-auto custom-scrollbar">
                <div className="p-4 space-y-4">
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 pb-2 tech-border-b">
                            <CameraIcon className="w-4 h-4 text-cyan-400" />
                            <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-100">Configuración de Sensor</h2>
                        </div>

                        <div className="relative">
                            <select
                                className="w-full bg-slate-950/50 border border-slate-700/50 rounded-lg p-3 text-sm focus:outline-none focus:border-cyan-500/50 transition-all text-slate-200 appearance-none"
                                value={camera.name}
                                onChange={handleCameraChange}
                                disabled={isSimulating}
                            >
                                {CAMERAS.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                            </select>
                            <div className="absolute right-3 top-3.5 pointer-events-none text-slate-500"><ChevronRight className="w-4 h-4 rotate-90" /></div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                            <div className="bg-slate-950/30 p-2 rounded-lg border border-white/5">
                                <div className="text-slate-500 uppercase mb-1">Sensor</div>
                                <div className="text-cyan-300">{camera.sensorWidth}mm</div>
                            </div>
                            <div className="bg-slate-950/30 p-2 rounded-lg border border-white/5">
                                <div className="text-slate-500 uppercase mb-1">Fotos</div>
                                <div className="text-cyan-300">{(camera.imageWidthPx * camera.imageHeightPx / 1000000).toFixed(1)}MP</div>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-2 tech-border-b">
                            <Settings className="w-4 h-4 text-cyan-400" />
                            <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-100">Misión y Terreno</h2>
                        </div>

                        <div className="space-y-4">
                            {[
                                { label: 'Altitud', val: mission.altitude, set: (v: number) => setMission({ ...mission, altitude: v }), min: 30, max: 250, unit: 'm' },
                                { label: 'Ancho Área', val: mission.areaWidth, set: (v: number) => setMission({ ...mission, areaWidth: v }), min: 50, max: 2000, unit: 'm' },
                                { label: 'Largo Área', val: mission.areaHeight, set: (v: number) => setMission({ ...mission, areaHeight: v }), min: 50, max: 2000, unit: 'm' },
                                { label: 'Ángulo', val: mission.gridAngle, set: (v: number) => setMission({ ...mission, gridAngle: v }), min: 0, max: 360, unit: '°' },
                                { label: 'Traslape Frontal', val: mission.frontOverlap, set: (v: number) => setMission({ ...mission, frontOverlap: v }), min: 20, max: 90, unit: '%' },
                                { label: 'Traslape Lateral', val: mission.sideOverlap, set: (v: number) => setMission({ ...mission, sideOverlap: v }), min: 20, max: 90, unit: '%' },
                            ].map((input) => (
                                <div key={input.label}>
                                    <div className="flex justify-between text-xs mb-2 items-center">
                                        <label className="text-slate-400 uppercase tracking-wide font-medium">{input.label}</label>
                                        <span className="font-mono text-cyan-300 bg-cyan-950/30 px-2 rounded">{input.val}{input.unit}</span>
                                    </div>
                                    <input
                                        type="range" min={input.min} max={input.max} step={input.label === 'Ángulo' ? "5" : "10"}
                                        value={input.val}
                                        onChange={(e) => input.set(Number(e.target.value))}
                                        className="scifi-input-range"
                                        disabled={isSimulating}
                                    />
                                </div>
                            ))}

                            <div className="pt-2 border-t border-white/10">
                                <label className="flex items-center justify-center gap-2 w-full p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 border-dashed rounded-lg cursor-pointer transition-colors group">
                                    <Upload className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 transition-colors" />
                                    <span className="text-xs text-slate-400 group-hover:text-cyan-300 transition-colors">Cargar KMZ / SHP</span>
                                    <input type="file" className="hidden" accept=".kml,.kmz,.shp,.zip" onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) onFileUpload(file);
                                    }} />
                                </label>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-4 pt-0 space-y-3">
                    {isMissionTooLong && (
                        <div className="bg-red-500/10 border border-red-500/30 p-3 rounded-xl flex items-start gap-2 animate-pulse">
                            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                            <p className="text-[10px] text-red-200">Batería Insuficiente: La misión supera los {MAX_FLIGHT_TIME} min permitidos.</p>
                        </div>
                    )}

                    <div className="flex gap-2">
                        <button
                            onClick={() => { if (!locationLocked) onToggleLock(); onSimulate(); }}
                            disabled={(isSimulating && !crashed) || (isMissionTooLong && !isSimulating)}
                            className={clsx(
                                "flex-1 py-4 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all border",
                                crashed ? 'bg-red-900 border-red-500 text-red-100 hover:bg-red-800' :
                                    isSimulating ? 'bg-slate-800 border-slate-700 text-slate-500' :
                                        isMissionTooLong ? 'bg-slate-900 border-slate-800 text-slate-600 grayscale cursor-not-allowed' :
                                            'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 border-cyan-400 text-white shadow-[0_0_15px_rgba(6,182,212,0.3)]'
                            )}
                        >
                            {crashed ? <><RefreshCw className="w-4 h-4" /> Reintentar</> :
                                isSimulating ? <><RefreshCw className="w-4 h-4 animate-spin" /> En Vuelo...</> :
                                    <><Play className="w-4 h-4 fill-current" /> Iniciar Misión</>}
                        </button>

                        {isSimulating && !crashed && (
                            <button onClick={onStop} className="px-5 rounded-xl bg-red-600/20 border border-red-500/50 text-red-400 hover:bg-red-500/40 transition-all">
                                <Square className="w-4 h-4 fill-current" />
                            </button>
                        )}
                    </div>

                </div>
            </div>
        </div>
    );
}

// --- Component: HUD ---

function HUD({ metrics, crashed, locationLocked, isSampling, simTime, mission }: { metrics: FlightMetrics, crashed: boolean, locationLocked: boolean, isSampling: boolean, simTime: number, mission: MissionParams }) {
    if (crashed) return (
        <div className="absolute right-6 top-6 z-10 w-80 pointer-events-none">
            <div className="glass-panel-heavy rounded-2xl p-6 border-red-500 bg-red-950/90 shadow-[0_0_30px_rgba(239,68,68,0.4)]">
                <div className="flex items-center gap-3 text-red-500 mb-3">
                    <AlertTriangle className="w-10 h-10" />
                    <div>
                        <h2 className="text-xl font-bold tracking-tighter">CRASH DETECTADO</h2>
                        <span className="text-[10px] uppercase font-bold text-red-400 opacity-70">Impacto con Terreno</span>
                    </div>
                </div>
                <p className="text-red-200 text-xs leading-relaxed">
                    La altitud de seguridad es menor que el relieve local. El dron ha cesado operaciones.
                </p>
            </div>
        </div>
    );

    return (
        <div className="absolute right-6 top-6 z-10 pointer-events-none space-y-4">
            {/* Live Telemetry Box (v4.19) */}
            {(simTime > 0) && !crashed && (
                <div className="glass-panel-heavy rounded-2xl p-4 w-80 pointer-events-auto bg-slate-950/60 border-cyan-500/20 shadow-[0_0_20px_rgba(6,182,212,0.1)]">
                    <div className="flex items-center gap-2 text-cyan-400 mb-3">
                        <Maximize className="w-4 h-4 animate-pulse" />
                        <h2 className="text-[10px] font-bold uppercase tracking-widest text-white">Telemetría en Vivo</h2>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider">Distancia</div>
                            <div className="flex items-baseline gap-1 font-mono">
                                <span className="text-xl font-bold text-white">{(simTime * mission.speed).toFixed(0)}</span>
                                <span className="text-[9px] text-cyan-400">m</span>
                            </div>
                        </div>
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider">Altitud AGL</div>
                            <div className="flex items-baseline gap-1 font-mono">
                                <span className="text-xl font-bold text-cyan-400">{mission.altitude}</span>
                                <span className="text-[9px] text-cyan-400">m</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="glass-panel-heavy rounded-2xl p-5 w-80 pointer-events-auto shadow-xl">
                <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2 text-cyan-400">
                        <Activity className="w-4 h-4" />
                        <h2 className="text-xs font-bold uppercase tracking-widest">Telemetría Misión</h2>
                    </div>
                    <div className="flex items-center gap-2">
                        {isSampling && (
                            <span className="text-[9px] text-cyan-400 bg-cyan-500/10 px-2 rounded-full font-bold border border-cyan-500/20 animate-pulse flex items-center gap-1">
                                <RefreshCw className="w-3 h-3 animate-spin" /> RELIEVE
                            </span>
                        )}
                        {!locationLocked && <span className="text-[9px] text-amber-400 bg-amber-500/10 px-2 rounded-full font-bold border border-amber-500/20">DIBUJANDO ÁREA</span>}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <div className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">GSD</div>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold font-mono text-white">{metrics.gsd.toFixed(2)}</span>
                            <span className="text-[10px] text-cyan-400">cm/px</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <div className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Imágenes</div>
                        <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-bold font-mono text-white">{metrics.totalPhotos}</span>
                            <span className="text-[10px] text-cyan-400">IMG</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <div className="text-[10px] uppercase text-slate-500 font-bold tracking-wider flex items-center gap-1"><Battery className="w-3 h-3" /> Tiempo</div>
                        <div className="flex items-baseline gap-1">
                            <span className={clsx("text-xl font-bold font-mono", metrics.flightTime > MAX_FLIGHT_TIME ? "text-red-500" : "text-white")}>
                                {Math.floor(metrics.flightTime)}<span className="text-xs">m</span> {Math.round((metrics.flightTime % 1) * 60)}<span className="text-xs">s</span>
                            </span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <div className="text-[10px] uppercase text-slate-500 font-bold tracking-wider flex items-center gap-1"><Database className="w-3 h-3" /> Almacén.</div>
                        <div className="flex items-baseline gap-1 font-mono">
                            <span className="text-xl font-bold text-white">{(metrics.memoryNeeded / 1024).toFixed(2)}</span>
                            <span className="text-[10px] text-cyan-400">GB</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Area Summary Box (v3.1) */}
            <div className="glass-panel rounded-2xl p-4 w-80 pointer-events-auto bg-slate-950/40 border-slate-700/30">
                <div className="flex items-center gap-2 text-blue-300 mb-3">
                    <Maximize className="w-4 h-4" />
                    <h2 className="text-[10px] font-bold uppercase tracking-widest">Resumen de Superficie</h2>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-950/40 p-2 rounded-lg border border-white/5">
                        <div className="text-[9px] uppercase text-slate-500 mb-1">Km²</div>
                        <div className="text-lg font-bold font-mono text-blue-200">{(metrics.coverageArea / 100).toFixed(4)}</div>
                    </div>
                    <div className="bg-slate-950/40 p-2 rounded-lg border border-white/5">
                        <div className="text-[9px] uppercase text-slate-500 mb-1">Hectáreas</div>
                        <div className="text-lg font-bold font-mono text-blue-200">{metrics.coverageArea.toFixed(2)}</div>
                    </div>
                </div>
            </div>

            <div className="glass-panel rounded-xl p-4 w-80 pointer-events-auto border-l-4 border-l-yellow-500">
                <div className="flex gap-3">
                    <Info className="w-5 h-5 text-yellow-500 shrink-0" />
                    <p className="text-xs text-slate-300">
                        <strong className="text-yellow-500 block mb-1">Misión Estudiantil:</strong>
                        {!locationLocked ? "Mueve el mapa y ajusta el ancho/largo para cubrir el área de interés." :
                            metrics.flightTime > MAX_FLIGHT_TIME ? "Misión INVÁLIDA: El tiempo de vuelo agota la batería." :
                                "Configuración óptima. Las líneas permanecen visibles durante el vuelo."}
                    </p>
                </div>
            </div>
        </div>
    );
}

// --- Component: MapViewer ---

interface MapViewerProps {
    mission: MissionParams;
    camera: Camera;
    gridWaypoints: Cesium.Cartesian3[];
    rthPoint: Cesium.Cartesian3 | null;
    dronePosition: Cesium.Cartesian3 | null;
    footprint: { width: number; height: number };
    targetLocation: Cesium.Cartesian3 | null;
    crashed: boolean;
    locationLocked: boolean;
    is3D: boolean;
    pulse: boolean;
    photoPoints?: Cesium.Cartesian3[];
    onCameraChange?: (center: Cesium.Cartesian3) => void;
    dataSources: Cesium.DataSource[];
}

function MapViewer({
    mission, camera, gridWaypoints, rthPoint, dronePosition, footprint, crashed, locationLocked, is3D, pulse, photoPoints = [], onCameraChange, dataSources
}: MapViewerProps) {
    const viewerRef = useRef<Cesium.Viewer | null>(null);
    const [terrain, setTerrain] = useState<Cesium.TerrainProvider | undefined>(undefined);

    useEffect(() => {
        if (viewerRef.current) {
            const viewer = viewerRef.current;

            // Remove old data sources
            viewer.dataSources.removeAll();

            // Add new ones
            dataSources.forEach(ds => {
                viewer.dataSources.add(ds);
            });

            // Fly to the last one if it exists
            if (dataSources.length > 0) {
                const lastDs = dataSources[dataSources.length - 1];
                viewer.flyTo(lastDs, {
                    duration: 3,
                    offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-45), 3000)
                });
            }
        }
    }, [dataSources]);

    useEffect(() => {
        const loadTerrain = async () => {
            try {
                // Usar CesiumTerrainProvider que es el tipo esperado por Resium Viewer
                const t = await Cesium.CesiumTerrainProvider.fromIonAssetId(1, {
                    requestVertexNormals: true,
                    requestWaterMask: true
                });
                setTerrain(t);
            } catch (e) {
                console.warn("No se pudo cargar el relieve. Usando fallback.", e);
                // Fallback a CesiumTerrainProvider si Terrain.fromWorldTerrain no está disponible
                try {
                    const fallback = await Cesium.CesiumTerrainProvider.fromIonAssetId(1);
                    setTerrain(fallback);
                } catch (e2) {
                    setTerrain(new Cesium.EllipsoidTerrainProvider());
                }
            }
        };
        loadTerrain();
    }, []);

    const initialZoomDone = useRef(false);
    useEffect(() => {
        if (gridWaypoints.length > 0 && viewerRef.current && (locationLocked || !initialZoomDone.current)) {
            const boundingSphere = Cesium.BoundingSphere.fromPoints(gridWaypoints);
            viewerRef.current.camera.flyToBoundingSphere(boundingSphere, {
                duration: 2.5,
                offset: new Cesium.HeadingPitchRange(0, is3D ? Cesium.Math.toRadians(-45) : Cesium.Math.toRadians(-90), boundingSphere.radius * (is3D ? 4.0 : 3.0))
            });
            initialZoomDone.current = true;
        }
    }, [gridWaypoints, locationLocked, is3D]);

    useEffect(() => {
        if (viewerRef.current) {
            const viewer = viewerRef.current;
            viewer.scene.globe.depthTestAgainstTerrain = true;
            // Ajustar exageración a 1.0 (normal) para una vista realista
            if ((viewer.scene as any).verticalExaggeration !== undefined) {
                (viewer.scene as any).verticalExaggeration = 1.0;
            } else if ((viewer.scene.globe as any).terrainExaggeration !== undefined) {
                (viewer.scene.globe as any).terrainExaggeration = 1.0;
            }
            viewer.scene.globe.enableLighting = true;
        }
    }, [is3D]);

    useEffect(() => {
        if (viewerRef.current && !locationLocked && onCameraChange) {
            const viewer = viewerRef.current;
            const removeEnd = viewer.camera.moveEnd.addEventListener(() => {
                if (locationLocked) return;
                const center = viewer.camera.pickEllipsoid(new Cesium.Cartesian2(viewer.canvas.clientWidth / 2, viewer.canvas.clientHeight / 2));
                if (center) {
                    const carto = Cesium.Cartographic.fromCartesian(center);
                    onCameraChange(Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, mission.altitude));
                }
            });
            return () => removeEnd();
        }
    }, [locationLocked, onCameraChange, mission.altitude]);

    return (
        <Viewer
            full
            key={terrain ? 'relief' : 'flat'} // Forzar refresco completo cuando el relieve esté listo
            ref={e => { if (e && e.cesiumElement) viewerRef.current = e.cesiumElement; }}
            terrainProvider={terrain || new Cesium.EllipsoidTerrainProvider()}
            infoBox={false} selectionIndicator={false} timeline={false} animation={false}
            baseLayerPicker={false} fullscreenButton={false} homeButton={false}
            navigationHelpButton={false} sceneModePicker={false} geocoder={false}
            className="h-full w-full"
            shadows={true}
        >
            <Scene requestRenderMode={false} />
            {/* Solo mostrar imágenes base si NO estamos en modo Google 3D HD (o siempre en 2D) */}
            {(!is3D || !mission.imageryProvider?.toString().includes('google')) && mission.imageryProvider && (
                <ImageryLayer imageryProvider={mission.imageryProvider} />
            )}

            {/* Eliminada capa de edificios para enfoque total en relieve topográfico */}

            {photoPoints.map((p, i) => (
                <Entity key={i} position={p}>
                    <BillboardGraphics
                        image="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxjaXJjbGUgY3g9IjQiIGN5PSI0IiByPSIzIiBmaWxsPSJ5ZWxsb3ciIC8+PC9zdmc+"
                        scale={1}
                        disableDepthTestDistance={1000000}
                        // Use NONE here because photoPoints are sampled as absolute positions in the sim loop
                        heightReference={Cesium.HeightReference.NONE}
                    />
                </Entity>
            ))}

            {gridWaypoints.length > 1 && (
                <Entity>
                    <PolylineGraphics
                        positions={gridWaypoints}
                        width={6}
                        material={Cesium.Color.WHITE.withAlpha(0.6)}
                        clampToGround={true}
                    />
                </Entity>
            )}

            {gridWaypoints.length > 1 && (
                <Entity>
                    <PolylineGraphics
                        positions={gridWaypoints}
                        width={2.5}
                        material={crashed ? Cesium.Color.RED.withAlpha(0.7) : Cesium.Color.fromCssColorString('#06b6d4')}
                    />
                </Entity>
            )}

            {gridWaypoints.length > 0 && rthPoint && (
                <Entity>
                    <PolylineGraphics
                        positions={[gridWaypoints[gridWaypoints.length - 1], rthPoint]}
                        width={2.5}
                        material={Cesium.Color.ORANGE}
                    />
                </Entity>
            )}

            {dronePosition && (
                <Entity position={dronePosition}>
                    <BillboardGraphics
                        image={camera.image || '/drone_v3.png'}
                        scale={pulse ? (camera.scale || 0.15) * 1.5 : (camera.scale || 0.15)}
                        color={crashed ? Cesium.Color.RED : Cesium.Color.WHITE}
                        // Use NONE because dronePosition comes from sampled absolute segments
                        heightReference={Cesium.HeightReference.NONE}
                        disableDepthTestDistance={Number.POSITIVE_INFINITY}
                    />
                </Entity>
            )}

            {dronePosition && !crashed && (
                <Entity position={dronePosition}>
                    <CylinderGraphics
                        length={mission.altitude}
                        topRadius={0}
                        bottomRadius={Math.max(footprint.width, footprint.height) / 2}
                        slices={4}
                        material={Cesium.Color.CYAN.withAlpha(0.08)}
                        heightReference={Cesium.HeightReference.NONE}
                    />
                </Entity>
            )}
        </Viewer>
    );
}

// --- Main App Component ---

function App() {
    const [dataSources, setDataSources] = useState<Cesium.DataSource[]>([]);
    const [camera, setCamera] = useState<Camera>(CAMERAS[0]);
    const [mission, setMission] = useState<MissionParams>({
        altitude: 100, frontOverlap: 80, sideOverlap: 70, speed: 10, gridAngle: 0, areaWidth: 600, areaHeight: 400
    });

    const [isSimulating, setIsSimulating] = useState(false);
    const [crashed, setCrashed] = useState(false);
    const [fullPath, setFullPath] = useState<Cesium.Cartesian3[]>([]);
    const [gridOnlyPath, setGridOnlyPath] = useState<Cesium.Cartesian3[]>([]);
    const [dronePos, setDronePos] = useState<Cesium.Cartesian3 | null>(null);
    const [locationLocked, setLocationLocked] = useState(false);
    const [is3D, setIs3D] = useState(true);
    const [pulse, setPulse] = useState(false);
    const [photoSpacing, setPhotoSpacing] = useState(0);
    const [imagerySource, setImagerySource] = useState('sat');
    const [mapMenuOpen, setMapMenuOpen] = useState(false);
    const [centerLocation, setCenterLocation] = useState<Cesium.Cartesian3 | null>(null);
    const [photoPoints, setPhotoPoints] = useState<Cesium.Cartesian3[]>([]);
    const [isSampling, setIsSampling] = useState(false);
    const [pathDistance, setPathDistance] = useState(0);
    const [simTime, setSimTime] = useState(0);
    const [totalPhotosEstimated, setTotalPhotosEstimated] = useState(0);

    const imageryProvider = useMemo(() => {
        const source = IMAGERY_PROVIDERS.find(p => p.id === imagerySource);
        if (source?.id === 'sat') return undefined;
        return new Cesium.UrlTemplateImageryProvider({ url: source?.url || '' });
    }, [imagerySource]);

    const metrics = useMemo<FlightMetrics>(() => {
        const footprint = getFootprint(camera, mission.altitude);
        const gsd = (mission.altitude * camera.sensorWidth * 100) / (camera.focalLength * camera.imageWidthPx);
        const areaBase = mission.areaWidth * mission.areaHeight;

        const lineSpacing = footprint.width * (1 - mission.sideOverlap / 100);
        const numberOfLines = Math.ceil(mission.areaHeight / lineSpacing);
        const pSpacing = footprint.height * (1 - mission.frontOverlap / 100);

        // Approximation for metrics
        const photosPerLine = Math.floor(mission.areaWidth / pSpacing) + 1;
        const totalPhotos = photosPerLine * numberOfLines;

        return {
            gsd,
            flightTime: pathDistance > 0 ? (pathDistance / mission.speed) / 60 : (mission.areaWidth * numberOfLines / mission.speed) / 60,
            totalPhotos: totalPhotosEstimated || totalPhotos,
            coverageArea: areaBase / 10000,
            memoryNeeded: (totalPhotosEstimated || totalPhotos) * 8,
        };
    }, [camera, mission, pathDistance, totalPhotosEstimated]);

    const generateGrid = useCallback((center: Cesium.Cartesian3) => {
        const footprint = getFootprint(camera, mission.altitude);
        const lineSpacing = footprint.width * (1 - mission.sideOverlap / 100);
        const pSpacing = footprint.height * (1 - mission.frontOverlap / 100);

        const transform = Cesium.Transforms.eastNorthUpToFixedFrame(center);
        const lines = [];
        const numberOfLines = Math.ceil(mission.areaHeight / lineSpacing);
        const yStart = -mission.areaHeight / 2;
        const xStart = -mission.areaWidth / 2;
        const xEnd = mission.areaWidth / 2;

        for (let i = 0; i < numberOfLines; i++) {
            const y = yStart + (i * lineSpacing);
            const isEve = i % 2 === 0;

            // Subdividir por distancia (cada 10m) para máxima resolución topográfica
            const lineLen = mission.areaWidth;
            const segments = Math.max(2, Math.ceil(lineLen / 10));
            for (let j = 0; j <= segments; j++) {
                const x = isEve
                    ? xStart + (xEnd - xStart) * (j / segments)
                    : xEnd - (xEnd - xStart) * (j / segments);

                // Rotación 2D
                const angleRad = Cesium.Math.toRadians(mission.gridAngle);
                const xRot = x * Math.cos(angleRad) - y * Math.sin(angleRad);
                const yRot = x * Math.sin(angleRad) + y * Math.cos(angleRad);

                lines.push(new Cesium.Cartesian3(xRot, yRot, mission.altitude));
            }
        }

        const gWaypoints = lines.map(p => Cesium.Matrix4.multiplyByPoint(transform, p, new Cesium.Cartesian3()));
        const fPath = [...gWaypoints];
        if (fPath.length > 0) fPath.push(fPath[0]);

        return { gridWaypoints: gWaypoints, fullPath: fPath, photoSpacing: pSpacing };
    }, [camera, mission]);

    useEffect(() => {
        // Initial center at terrain level (height 0 in Cartesian3 to be relative)
        setCenterLocation(Cesium.Cartesian3.fromDegrees(-70.6506, -33.4372, 0));
    }, []);

    useEffect(() => {
        if (!centerLocation) return;
        const grid = generateGrid(centerLocation);
        setPhotoSpacing(grid.photoSpacing);

        const applyTerrainFollowing = async () => {
            setIsSampling(true);
            try {
                // Usar el proveedor de terreno global con el token ya configurado
                const tp = await Cesium.CesiumTerrainProvider.fromIonAssetId(1);

                // Muestrear alturas para la ruta completa (animación)
                const fullCarto = grid.fullPath.map(p => Cesium.Cartographic.fromCartesian(p));
                const sampledFull = await Cesium.sampleTerrainMostDetailed(tp, fullCarto);
                const terrainAwareFull = sampledFull.map(c =>
                    Cesium.Cartesian3.fromRadians(c.longitude, c.latitude, (c.height || 0) + mission.altitude)
                );

                // Muestrear alturas para la cuadrícula visual
                const gridCarto = grid.gridWaypoints.map(p => Cesium.Cartographic.fromCartesian(p));
                const sampledGrid = await Cesium.sampleTerrainMostDetailed(tp, gridCarto);
                const terrainAwareGrid = sampledGrid.map(c =>
                    Cesium.Cartesian3.fromRadians(c.longitude, c.latitude, (c.height || 0) + mission.altitude)
                );

                setFullPath(terrainAwareFull);
                setGridOnlyPath(terrainAwareGrid);

                // Calcular distancia exacta y fotos estimadas con datos 3D
                let totalDist = 0;
                for (let i = 0; i < terrainAwareFull.length - 1; i++) {
                    totalDist += Cesium.Cartesian3.distance(terrainAwareFull[i], terrainAwareFull[i + 1]);
                }
                setPathDistance(totalDist);

                // Cálculo exacto de fotos basándose en espaciado lineal
                const estPhotos = Math.floor(totalDist / grid.photoSpacing);
                setTotalPhotosEstimated(estPhotos);

            } catch (e) {
                console.warn("Terrain sampling failed, fallback to relative:", e);
                setFullPath(grid.fullPath);
                setGridOnlyPath(grid.gridWaypoints);
            } finally {
                setIsSampling(false);
            }
        };

        applyTerrainFollowing();
    }, [centerLocation, generateGrid, mission.altitude]);

    const requestRef = useRef<number | undefined>(undefined);
    const startTimeRef = useRef<number | undefined>(undefined);
    const lastPhotoDistRef = useRef(0);

    const animate = useCallback((time: number) => {
        if (!startTimeRef.current) startTimeRef.current = time;
        const simSpeedMultiplier = 5;
        const realElapsedTime = (time - startTimeRef.current) / 1000;
        const targetDist = realElapsedTime * mission.speed * simSpeedMultiplier;
        setSimTime(realElapsedTime * simSpeedMultiplier);

        let curTotalDist = 0;
        let pos: Cesium.Cartesian3 | null = null;
        let isRTH = false;

        for (let i = 0; i < fullPath.length - 1; i++) {
            const segLen = Cesium.Cartesian3.distance(fullPath[i], fullPath[i + 1]);
            if (targetDist >= curTotalDist && targetDist <= curTotalDist + segLen) {
                const alpha = (targetDist - curTotalDist) / segLen;
                pos = Cesium.Cartesian3.lerp(fullPath[i], fullPath[i + 1], alpha, new Cesium.Cartesian3());
                // El último tramo de fullPath es el regreso al punto inicial (RTH)
                if (i === fullPath.length - 2) isRTH = true;
                break;
            }
            curTotalDist += segLen;
        }

        if (pos) {
            setDronePos(pos);

            // Lógica de "Catch-up" para fotos (evitar saltos por lag)
            // No tomamos fotos en el tramo de Regreso a Casa (RTH)
            if (!isRTH) {
                while (targetDist - lastPhotoDistRef.current > photoSpacing) {
                    const nextPhotoDist = lastPhotoDistRef.current + photoSpacing;
                    // Interpolamos la posición exacta de la foto para mayor precisión visual
                    let photoPos: Cesium.Cartesian3 | null = null;
                    let pAccDist = 0;
                    for (let i = 0; i < fullPath.length - 1; i++) {
                        const sLen = Cesium.Cartesian3.distance(fullPath[i], fullPath[i + 1]);
                        if (nextPhotoDist >= pAccDist && nextPhotoDist <= pAccDist + sLen) {
                            const pAlpha = (nextPhotoDist - pAccDist) / sLen;
                            photoPos = Cesium.Cartesian3.lerp(fullPath[i], fullPath[i + 1], pAlpha, new Cesium.Cartesian3());
                            break;
                        }
                        pAccDist += sLen;
                    }

                    if (photoPos) {
                        setPhotoPoints(prev => [...prev, photoPos!]);
                        setPulse(true);
                        setTimeout(() => setPulse(false), 150);
                    }
                    lastPhotoDistRef.current = nextPhotoDist;
                }
            } else {
                // Durante RTH simplemente actualizamos la distancia recorrida para no disparar fotos al volver a empezar
                lastPhotoDistRef.current = targetDist;
            }

            if (mission.altitude < 40 && Math.random() < 0.005) { setCrashed(true); setIsSimulating(false); return; }
            requestRef.current = requestAnimationFrame(animate);
        } else {
            setIsSimulating(false);
            if (fullPath.length > 0) setDronePos(fullPath[0]);
        }
    }, [mission.speed, fullPath, photoSpacing, mission.altitude]);

    const handleSimulate = () => {
        if (crashed) { setCrashed(false); setPhotoPoints([]); return; }
        setIsSimulating(true);
        setPhotoPoints([]);
        lastPhotoDistRef.current = 0;
        startTimeRef.current = undefined;
        requestRef.current = requestAnimationFrame(animate);
    };

    const handleStop = () => {
        setIsSimulating(false);
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };

    const handleSearch = async (query: string) => {
        try {
            const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`);
            const d = await r.json();
            if (d?.length > 0) {
                setCenterLocation(Cesium.Cartesian3.fromDegrees(parseFloat(d[0].lon), parseFloat(d[0].lat), 0));
                setLocationLocked(true);
                setIsSimulating(false);
            }
        } catch (e) { console.error(e); }
    };

    const handleFileUpload = async (file: File) => {
        const name = file.name.toLowerCase();
        try {
            if (name.endsWith('.kml') || name.endsWith('.kmz')) {
                const ds = await Cesium.KmlDataSource.load(file, {
                    camera: Cesium.Viewer.prototype.camera,
                    canvas: Cesium.Viewer.prototype.canvas
                });
                setDataSources(prev => [...prev, ds]);
            } else if (name.endsWith('.zip') || name.endsWith('.shp')) {
                const buffer = await file.arrayBuffer();
                const geojson = await shp(buffer);
                const ds = await Cesium.GeoJsonDataSource.load(geojson, {
                    stroke: Cesium.Color.HOTPINK,
                    fill: Cesium.Color.HOTPINK.withAlpha(0.3),
                    strokeWidth: 3
                });
                setDataSources(prev => [...prev, ds]);
            }
        } catch (error) {
            console.error("Error al cargar archivo:", error);
            alert("Error cargando el archivo. Asegúrate de que es un formato válido (KMZ, KML, o ZIP con Shapefile).");
        }
    };

    useEffect(() => () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); }, []);

    return (
        <div className="relative h-screen w-screen bg-slate-950 overflow-hidden font-sans">
            <div className="absolute inset-0 z-0">
                <MapViewer
                    mission={{ ...mission, imageryProvider }} camera={camera}
                    dataSources={dataSources}
                    gridWaypoints={gridOnlyPath}
                    rthPoint={fullPath.length > 0 ? fullPath[0] : null}
                    dronePosition={(isSimulating || crashed) ? (dronePos || (fullPath.length > 0 ? fullPath[0] : null)) : null}
                    footprint={getFootprint(camera, mission.altitude)} targetLocation={centerLocation}
                    crashed={crashed} locationLocked={locationLocked}
                    is3D={is3D} pulse={pulse} photoPoints={photoPoints}
                    onCameraChange={setCenterLocation}
                />
            </div>

            <ControlPanel
                camera={camera} setCamera={setCamera} mission={mission} setMission={setMission}
                onSimulate={handleSimulate} onStop={handleStop}
                isSimulating={isSimulating} crashed={crashed}
                onSearch={handleSearch} locationLocked={locationLocked}
                onToggleLock={() => setLocationLocked(!locationLocked)}
                is3D={is3D} onToggleView={() => setIs3D(!is3D)}
                flightTime={metrics.flightTime}
                onFileUpload={handleFileUpload}
            />

            {/* Aesthetic Map Picker (v4.7) - Recreating original style in bottom-left */}
            <div className="absolute left-[410px] bottom-6 z-20 pointer-events-none">
                <div className="relative">
                    <button
                        onClick={() => setMapMenuOpen(!mapMenuOpen)}
                        className={clsx(
                            "flex items-center gap-2 px-4 py-2.5 bg-slate-950/90 border border-slate-700/50 rounded-2xl shadow-2xl backdrop-blur-xl pointer-events-auto hover:border-cyan-500/50 transition-all",
                            mapMenuOpen && "border-cyan-500 ring-1 ring-cyan-500/30"
                        )}
                    >
                        <Layers className={clsx("w-5 h-5", mapMenuOpen ? "text-cyan-400" : "text-slate-400")} />
                        <span className="text-[10px] uppercase font-bold tracking-widest text-slate-300">Capas de Mapa</span>
                    </button>

                    {mapMenuOpen && (
                        <div className="absolute bottom-full left-0 mb-4 bg-slate-950/95 border border-slate-700/50 rounded-2xl p-4 shadow-3xl backdrop-blur-2xl pointer-events-auto w-[480px] animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-2">
                                <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Seleccionar Mapa Base</h3>
                                <div className="flex items-center gap-2 text-[8px] text-slate-500 uppercase font-bold">
                                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div> Soportan Relieve 3D
                                </div>
                            </div>

                            <div className="grid grid-cols-4 gap-3">
                                {IMAGERY_PROVIDERS.map((ip) => (
                                    <button
                                        key={ip.id}
                                        onClick={() => { setImagerySource(ip.id); setMapMenuOpen(false); }}
                                        className={clsx(
                                            "group relative flex flex-col gap-2 transition-all",
                                            imagerySource === ip.id ? "opacity-100" : "opacity-70 hover:opacity-100"
                                        )}
                                    >
                                        <div className={clsx(
                                            "relative w-full aspect-square rounded-xl border-2 transition-all overflow-hidden bg-slate-900",
                                            imagerySource === ip.id ? "border-cyan-500 shadow-[0_0_15px_rgba(6,182,212,0.4)]" : "border-slate-800 group-hover:border-slate-600"
                                        )}>
                                            <img
                                                src={ip.thumb}
                                                alt={ip.name}
                                                className="absolute inset-0 w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity"
                                                onError={(e) => {
                                                    (e.target as HTMLImageElement).style.display = 'none';
                                                }}
                                            />
                                            {ip.relief && (
                                                <div className="absolute top-1 right-1 bg-emerald-500/20 backdrop-blur-sm border border-emerald-500/50 p-0.5 rounded shadow-sm" title="Soporta Relieve 3D">
                                                    <Maximize className="w-2.5 h-2.5 text-emerald-400" />
                                                </div>
                                            )}
                                            {imagerySource === ip.id && (
                                                <div className="absolute inset-0 bg-cyan-500/10 flex items-center justify-center">
                                                    <div className="w-6 h-6 bg-cyan-500 rounded-full flex items-center justify-center shadow-lg">
                                                        <ChevronRight className="w-4 h-4 text-white -rotate-90" />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                        <span className={clsx(
                                            "text-[9px] font-bold uppercase tracking-tight text-center leading-tight",
                                            imagerySource === ip.id ? "text-cyan-400" : "text-slate-500 group-hover:text-slate-300"
                                        )}>
                                            {ip.name}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <HUD
                metrics={metrics}
                crashed={crashed}
                locationLocked={locationLocked}
                isSampling={isSampling}
                simTime={simTime}
                mission={mission}
            />

            <div className="absolute bottom-4 right-6 text-[10px] text-white/30 font-mono z-10 pointer-events-none">
                VER_SIM_PRO_4.2.0 &#8226; <span className="text-cyan-500/50">LICENCIA_EDUCATIVA_AVANZADA</span>
            </div>
        </div>
    );
}

export default App;
