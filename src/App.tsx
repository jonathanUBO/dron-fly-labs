
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import * as Cesium from 'cesium';
import { Viewer, Entity, PolylineGraphics, CylinderGraphics, BillboardGraphics, ModelGraphics, Scene, ImageryLayer } from 'resium';
import { Plane, Camera as CameraIcon, Play, ChevronRight, Activity, Info, RefreshCw, Square, Search, AlertTriangle, Lock, Unlock, Battery, Layers, Maximize, Upload, Wind, Thermometer, Droplets, Eye, Cloud, BookOpen, CheckCircle, XCircle, HelpCircle, Settings, Sliders, CheckCircle2 } from 'lucide-react';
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
    lineSpacing: number;
    photoSpacing: number;
    footprintWidth: number;
    footprintHeight: number;
}

// --- Educational System Types ---

interface StudentParameters {
    expectedGSD: string;
    calculatedAltitude: string;
    frontOverlap: string;
    sideOverlap: string;
    lineSpacing: string;
    photoSpacing: string;
    expectedPhotos: string;
    expectedFlightTime: string;
}

interface ValidationResult {
    isValid: boolean;
    errors: ValidationError[];
    warnings: string[];
    score: number;
}

interface ValidationError {
    field: keyof StudentParameters;
    message: string;
    hint: string;
    expected: number;
    received: number;
}

interface WeatherData {
    windSpeed: number;
    windDirection: number;
    temperature: number;
    humidity: number;
    visibility: number;
    weatherCode: number;
    isFlightSafe: boolean;
    weatherWarning?: string;
    description: string;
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

// --- Educational System Constants ---

const TOLERANCE = 0.10; // 10% tolerance for student calculations
const MAX_WIND_SPEED = 10; // m/s
const MIN_VISIBILITY = 5; // km

// Authentication passwords (simple - in production use proper auth)
const TEACHER_PASSWORD = 'docente2024';
const STUDENT_PASSWORD = 'estudiante2024';

// User roles
type UserRole = 'none' | 'teacher' | 'student';

const INITIAL_STUDENT_PARAMS: StudentParameters = {
    expectedGSD: '',
    calculatedAltitude: '',
    frontOverlap: '',
    sideOverlap: '',
    lineSpacing: '',
    photoSpacing: '',
    expectedPhotos: '',
    expectedFlightTime: '',
};

const INITIAL_MISSION: MissionParams = {
    altitude: 100,
    frontOverlap: 80,
    sideOverlap: 70,
    speed: 10,
    gridAngle: 0,
    areaWidth: 600,
    areaHeight: 400
};

const WEATHER_CODES: Record<number, string> = {
    0: 'Despejado',
    1: 'Principalmente despejado',
    2: 'Parcialmente nublado',
    3: 'Nublado',
    45: 'Niebla',
    48: 'Niebla con escarcha',
    51: 'Llovizna ligera',
    53: 'Llovizna moderada',
    55: 'Llovizna densa',
    61: 'Lluvia ligera',
    63: 'Lluvia moderada',
    65: 'Lluvia intensa',
    71: 'Nieve ligera',
    73: 'Nieve moderada',
    75: 'Nieve intensa',
    80: 'Chubascos ligeros',
    81: 'Chubascos moderados',
    82: 'Chubascos intensos',
    95: 'Tormenta eléctrica',
};

// --- Weather API Function ---

const fetchWeatherData = async (lat: number, lon: number): Promise<WeatherData | null> => {
    try {
        const response = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
            `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,visibility`
        );
        if (!response.ok) throw new Error('Weather API error');
        const data = await response.json();

        const windSpeed = data.current.wind_speed_10m / 3.6; // km/h to m/s
        const visibility = (data.current.visibility || 10000) / 1000; // m to km
        const weatherCode = data.current.weather_code || 0;

        // Determine if conditions are safe for flight
        const isRaining = [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(weatherCode);
        const isStormy = weatherCode >= 95;
        const isFlightSafe = windSpeed < MAX_WIND_SPEED && visibility > MIN_VISIBILITY && !isRaining && !isStormy;

        let weatherWarning: string | undefined;
        if (windSpeed >= MAX_WIND_SPEED) {
            weatherWarning = `Viento excesivo (${windSpeed.toFixed(1)} m/s). Máximo permitido: ${MAX_WIND_SPEED} m/s`;
        } else if (visibility <= MIN_VISIBILITY) {
            weatherWarning = `Visibilidad reducida (${visibility.toFixed(1)} km). Mínimo requerido: ${MIN_VISIBILITY} km`;
        } else if (isRaining) {
            weatherWarning = 'Condiciones de lluvia. Vuelo no recomendado.';
        } else if (isStormy) {
            weatherWarning = '¡ALERTA! Tormenta eléctrica detectada. Vuelo prohibido.';
        }

        return {
            windSpeed,
            windDirection: data.current.wind_direction_10m,
            temperature: data.current.temperature_2m,
            humidity: data.current.relative_humidity_2m,
            visibility,
            weatherCode,
            isFlightSafe,
            weatherWarning,
            description: WEATHER_CODES[weatherCode] || 'Desconocido',
        };
    } catch (error) {
        console.error('Error fetching weather:', error);
        return null;
    }
};

// --- Student Parameter Validation ---

const validateStudentParameters = (
    student: StudentParameters,
    actual: FlightMetrics,
    _camera: Camera, // Reserved for future use in advanced validation
    mission: MissionParams
): ValidationResult => {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];
    let correctAnswers = 0;
    const totalFields = 8;

    const validateField = (
        field: keyof StudentParameters,
        studentValue: string,
        expectedValue: number,
        fieldName: string,
        hint: string,
        unit: string
    ) => {
        const parsed = parseFloat(studentValue);
        if (isNaN(parsed) || studentValue.trim() === '') {
            errors.push({
                field,
                message: `${fieldName} no ingresado`,
                hint: 'Ingresa un valor numérico',
                expected: expectedValue,
                received: 0,
            });
            return;
        }

        const diff = Math.abs(parsed - expectedValue) / expectedValue;
        if (diff > TOLERANCE) {
            errors.push({
                field,
                message: `${fieldName} incorrecto (${parsed.toFixed(2)}${unit})`,
                hint,
                expected: expectedValue,
                received: parsed,
            });
        } else {
            correctAnswers++;
            if (diff > 0.05) {
                warnings.push(`${fieldName}: Valor aceptable pero mejorable (error: ${(diff * 100).toFixed(1)}%)`);
            }
        }
    };

    // Validate GSD
    validateField(
        'expectedGSD',
        student.expectedGSD,
        actual.gsd,
        'GSD',
        'Fórmula: GSD = (H × Sw × 100) / (f × ImageWidth)',
        ' cm/px'
    );

    // Validate Altitude
    validateField(
        'calculatedAltitude',
        student.calculatedAltitude,
        mission.altitude,
        'Altitud',
        'Verifica que la altitud permita obtener el GSD deseado',
        ' m'
    );

    // Validate Front Overlap
    validateField(
        'frontOverlap',
        student.frontOverlap,
        mission.frontOverlap,
        'Traslape Frontal',
        'Valor típico: 70-85% para fotogrametría',
        '%'
    );

    // Validate Side Overlap
    validateField(
        'sideOverlap',
        student.sideOverlap,
        mission.sideOverlap,
        'Traslape Lateral',
        'Valor típico: 60-75% para fotogrametría',
        '%'
    );

    // Validate Line Spacing
    validateField(
        'lineSpacing',
        student.lineSpacing,
        actual.lineSpacing,
        'Espaciado entre Líneas',
        'Fórmula: D_lateral = Footprint_W × (1 - SideOverlap/100)',
        ' m'
    );

    // Validate Photo Spacing
    validateField(
        'photoSpacing',
        student.photoSpacing,
        actual.photoSpacing,
        'Espaciado entre Fotos',
        'Fórmula: D_frontal = Footprint_H × (1 - FrontOverlap/100)',
        ' m'
    );

    // Validate Expected Photos
    validateField(
        'expectedPhotos',
        student.expectedPhotos,
        actual.totalPhotos,
        'Número de Fotos',
        'Calcula: (Área / Espaciado) considerando líneas y fotos por línea',
        ''
    );

    // Validate Flight Time
    validateField(
        'expectedFlightTime',
        student.expectedFlightTime,
        actual.flightTime,
        'Tiempo de Vuelo',
        'Fórmula: Tiempo = Distancia_Total / Velocidad',
        ' min'
    );

    const score = Math.round((correctAnswers / totalFields) * 100);

    return {
        isValid: errors.length === 0,
        errors,
        warnings,
        score,
    };
};


// --- Component: FormulaPanel ---

function FormulaPanel({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
    return (
        <div className="glass-panel rounded-xl overflow-hidden">
            <button
                onClick={onToggle}
                className="w-full flex items-center justify-between p-3 hover:bg-white/5 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-100">Fórmulas de Referencia</span>
                </div>
                <ChevronRight className={clsx("w-4 h-4 text-slate-400 transition-transform", isOpen && "rotate-90")} />
            </button>

            {isOpen && (
                <div className="p-3 pt-0 space-y-3 text-[10px] font-mono border-t border-white/10">
                    <div className="bg-gradient-to-r from-amber-900/20 to-transparent p-2 rounded-lg border-l-2 border-amber-500">
                        <div className="text-amber-300 font-bold mb-1">GSD (Ground Sample Distance)</div>
                        <code className="text-slate-300">GSD = (H × Sw × 100) / (f × ImageWidth)</code>
                        <div className="text-slate-500 mt-1">Donde: H=altitud, Sw=ancho sensor (mm), f=focal (mm)</div>
                    </div>

                    <div className="bg-gradient-to-r from-cyan-900/20 to-transparent p-2 rounded-lg border-l-2 border-cyan-500">
                        <div className="text-cyan-300 font-bold mb-1">Huella del Sensor</div>
                        <code className="text-slate-300">Footprint_W = (H × Sw) / f</code>
                        <code className="text-slate-300 block">Footprint_H = (H × Sh) / f</code>
                    </div>

                    <div className="bg-gradient-to-r from-purple-900/20 to-transparent p-2 rounded-lg border-l-2 border-purple-500">
                        <div className="text-purple-300 font-bold mb-1">Espaciado entre Líneas</div>
                        <code className="text-slate-300">D_lateral = Footprint_W × (1 - SideOverlap/100)</code>
                    </div>

                    <div className="bg-gradient-to-r from-emerald-900/20 to-transparent p-2 rounded-lg border-l-2 border-emerald-500">
                        <div className="text-emerald-300 font-bold mb-1">Espaciado entre Fotos</div>
                        <code className="text-slate-300">D_frontal = Footprint_H × (1 - FrontOverlap/100)</code>
                    </div>

                    <div className="bg-gradient-to-r from-rose-900/20 to-transparent p-2 rounded-lg border-l-2 border-rose-500">
                        <div className="text-rose-300 font-bold mb-1">Tiempo de Vuelo</div>
                        <code className="text-slate-300">Tiempo (min) = Distancia_Total / (Velocidad × 60)</code>
                    </div>
                </div>
            )}
        </div>
    );
}

// --- Component: WeatherPanel ---

function WeatherPanel({ weather, isLoading }: { weather: WeatherData | null; isLoading: boolean }) {
    if (isLoading) { // Changed 'loading' to 'isLoading' to match existing prop
        return (
            <div className="glass-panel rounded-xl p-3">
                <div className="flex items-center gap-2 text-slate-400 animate-pulse">
                    <Wind className="w-4 h-4 animate-spin" />
                    <span className="text-xs">Cargando condiciones meteorológicas...</span>
                </div>
            </div>
        );
    }

    if (!weather) {
        return (
            <div className="glass-panel rounded-xl p-3 border-slate-700">
                <div className="flex items-center gap-2 text-slate-500">
                    <Cloud className="w-4 h-4" />
                    <span className="text-xs">Datos meteorológicos no disponibles</span>
                </div>
            </div>
        );
    }

    return (
        <div className={clsx(
            "glass-panel rounded-xl p-3",
            !weather.isFlightSafe && "border-red-500/50 bg-red-950/20"
        )}>
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                    <Cloud className={clsx("w-4 h-4", weather.isFlightSafe ? "text-cyan-400" : "text-red-400")} />
                    <span className="text-xs font-bold uppercase tracking-wider text-white">Clima Actual</span>
                </div>
                <span className={clsx(
                    "text-[9px] px-2 py-0.5 rounded-full font-bold uppercase",
                    weather.isFlightSafe
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                        : "bg-red-500/20 text-red-400 border border-red-500/30"
                )}>
                    {weather.isFlightSafe ? "Apto para vuelo" : "No apto"}
                </span>
            </div>

            <div className="text-[10px] text-slate-400 mb-2">{weather.description}</div>

            <div className="grid grid-cols-4 gap-2">
                <div className="bg-slate-950/50 p-2 rounded-lg text-center">
                    <Wind className="w-3 h-3 text-cyan-400 mx-auto mb-1" />
                    <div className="text-[10px] text-white font-bold">{weather.windSpeed.toFixed(1)}</div>
                    <div className="text-[8px] text-slate-500">m/s</div>
                </div>
                <div className="bg-slate-950/50 p-2 rounded-lg text-center">
                    <Thermometer className="w-3 h-3 text-orange-400 mx-auto mb-1" />
                    <div className="text-[10px] text-white font-bold">{weather.temperature.toFixed(0)}</div>
                    <div className="text-[8px] text-slate-500">°C</div>
                </div>
                <div className="bg-slate-950/50 p-2 rounded-lg text-center">
                    <Droplets className="w-3 h-3 text-blue-400 mx-auto mb-1" />
                    <div className="text-[10px] text-white font-bold">{weather.humidity}</div>
                    <div className="text-[8px] text-slate-500">%</div>
                </div>
                <div className="bg-slate-950/50 p-2 rounded-lg text-center">
                    <Eye className="w-3 h-3 text-purple-400 mx-auto mb-1" />
                    <div className="text-[10px] text-white font-bold">{weather.visibility.toFixed(1)}</div>
                    <div className="text-[8px] text-slate-500">km</div>
                </div>
            </div>

            {weather.weatherWarning && (
                <div className="mt-2 p-2 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start gap-2">
                    <AlertTriangle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />
                    <span className="text-[10px] text-red-200">{weather.weatherWarning}</span>
                </div>
            )}
        </div>
    );
}

// --- Component: StudentInputField ---

interface StudentInputFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    unit: string;
    error?: ValidationError;
    disabled?: boolean;
    placeholder?: string;
}

function StudentInputField({ label, value, onChange, unit, error, disabled, placeholder = "???" }: StudentInputFieldProps) {
    const hasError = !!error;
    const hasValue = value.trim() !== '';

    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase tracking-wide font-medium text-slate-400">{label}</label>
                {hasError && (
                    <div className="group relative">
                        <HelpCircle className="w-3 h-3 text-red-400 cursor-help" />
                        <div className="absolute right-0 top-full mt-1 w-48 p-2 bg-slate-900 border border-red-500/30 rounded-lg text-[9px] text-red-200 opacity-0 group-hover:opacity-100 transition-opacity z-50 pointer-events-none">
                            <div className="font-bold mb-1">{error.message}</div>
                            <div className="text-slate-400">{error.hint}</div>
                        </div>
                    </div>
                )}
            </div>
            <div className="relative">
                <input
                    type="number"
                    step="any"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    disabled={disabled}
                    placeholder={placeholder}
                    className={clsx(
                        "student-input w-full",
                        hasError && "student-input-error",
                        hasValue && !hasError && "student-input-filled"
                    )}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 font-mono">
                    {unit}
                </span>
            </div>
        </div>
    );
}

// --- Component: LoginScreen ---

interface LoginScreenProps {
    onLogin: (role: UserRole) => void;
}

function LoginScreen({ onLogin }: LoginScreenProps) {
    const [selectedRole, setSelectedRole] = useState<'teacher' | 'student' | null>(null);
    const [password, setPassword] = useState('');
    const [error, setError] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const [splashComplete, setSplashComplete] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSplashComplete(true);
        }, 2500);
        return () => clearTimeout(timer);
    }, []);

    const handleLogin = () => {
        if (!selectedRole) return;

        const correctPassword = selectedRole === 'teacher' ? TEACHER_PASSWORD : STUDENT_PASSWORD;
        if (password === correctPassword) {
            onLogin(selectedRole);
        } else {
            setError(true);
            setTimeout(() => setError(false), 2000);
        }
    };

    if (!splashComplete) {
        return (
            <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-slate-950 text-white overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-900/20 via-slate-950 to-slate-950" />

                {/* Drone SVG Animation */}
                <div className="relative mb-8 animate-[bounce_3s_infinite]">
                    <div className="absolute inset-0 bg-cyan-500 blur-3xl opacity-20 animate-pulse" />
                    <Plane className="w-24 h-24 text-cyan-400 drop-shadow-[0_0_15px_rgba(34,211,238,0.5)]" />

                    {/* Propellers */}
                    <div className="absolute -top-4 -left-4 w-8 h-8 border-2 border-cyan-500/30 rounded-full animate-spin [animation-duration:0.2s]" />
                    <div className="absolute -top-4 -right-4 w-8 h-8 border-2 border-cyan-500/30 rounded-full animate-spin [animation-duration:0.2s]" />
                    <div className="absolute -bottom-4 -left-4 w-8 h-8 border-2 border-cyan-500/30 rounded-full animate-spin [animation-duration:0.2s]" />
                    <div className="absolute -bottom-4 -right-4 w-8 h-8 border-2 border-cyan-500/30 rounded-full animate-spin [animation-duration:0.2s]" />
                </div>

                <div className="relative z-10 text-center space-y-4">
                    <h1 className="text-5xl font-bold tracking-tighter bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 bg-clip-text text-transparent animate-[pulse_2s_infinite]">
                        DronFlyLabs
                    </h1>
                    <p className="text-slate-400 text-sm tracking-[0.2em] uppercase animate-[fadeIn_1s_ease-out_0.5s_both]">
                        Inicializando Sistemas...
                    </p>
                </div>

                <div className="absolute bottom-10 w-64 h-1 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-cyan-500 to-blue-600 animate-[width_2.5s_ease-in-out_both]" style={{ width: '0%', animationName: 'loadingConfig' }} />
                    <style>{`
                        @keyframes loadingConfig {
                            0% { width: 0%; }
                            50% { width: 70%; }
                            100% { width: 100%; }
                        }
                    `}</style>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 animate-[fadeIn_0.5s_ease-out]">
            {/* Background pattern */}
            <div className="absolute inset-0 opacity-10">
                <div className="absolute inset-0" style={{
                    backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(6,182,212,0.3) 1px, transparent 0)',
                    backgroundSize: '40px 40px'
                }} />
            </div>

            <div className="relative z-10 w-full max-w-3xl px-6">
                {/* Logo and Title */}
                <div className="text-center mb-10">
                    <div className="flex items-center justify-center gap-4 mb-4">
                        <div className="w-16 h-16 bg-cyan-500/20 rounded-2xl flex items-center justify-center border border-cyan-500/30 shadow-lg shadow-cyan-500/20">
                            <Plane className="w-8 h-8 text-cyan-400" />
                        </div>
                        <div className="text-left">
                            <h1 className="text-4xl font-bold text-white tracking-tight">DronFlyLabs</h1>
                            <p className="text-cyan-400 text-sm font-medium tracking-wider uppercase">Simulador de Fotogrametría Aérea</p>
                        </div>
                    </div>
                    <p className="text-slate-400 text-sm max-w-md mx-auto">
                        Plataforma educativa para el aprendizaje de planificación de vuelos fotogramétricos
                    </p>
                </div>

                {!selectedRole ? (
                    /* Role Selection */
                    <div className="grid md:grid-cols-2 gap-6">
                        {/* Teacher Card */}
                        <button
                            onClick={() => setSelectedRole('teacher')}
                            className="glass-panel-heavy group rounded-2xl p-8 text-left transition-all duration-300 hover:scale-[1.02] hover:border-amber-500/50 border-2 border-transparent"
                        >
                            <div className="w-14 h-14 bg-amber-500/20 rounded-xl flex items-center justify-center mb-4 group-hover:bg-amber-500/30 transition-colors">
                                <BookOpen className="w-7 h-7 text-amber-400" />
                            </div>
                            <h2 className="text-2xl font-bold text-white mb-2">Modo Docente</h2>
                            <p className="text-slate-400 text-sm leading-relaxed mb-4">
                                Configura los parámetros de la misión utilizando el sistema automático. Los estudiantes deberán calcular estos valores.
                            </p>
                            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
                                <Lock className="w-3 h-3" />
                                Acceso Protegido
                            </div>
                        </button>

                        {/* Student Card */}
                        <button
                            onClick={() => setSelectedRole('student')}
                            className="glass-panel-heavy group rounded-2xl p-8 text-left transition-all duration-300 hover:scale-[1.02] hover:border-emerald-500/50 border-2 border-transparent"
                        >
                            <div className="w-14 h-14 bg-emerald-500/20 rounded-xl flex items-center justify-center mb-4 group-hover:bg-emerald-500/30 transition-colors">
                                <Activity className="w-7 h-7 text-emerald-400" />
                            </div>
                            <h2 className="text-2xl font-bold text-white mb-2">Modo Estudiante</h2>
                            <p className="text-slate-400 text-sm leading-relaxed mb-4">
                                Calcula manualmente los parámetros de vuelo usando las fórmulas de fotogrametría y valida tus resultados.
                            </p>
                            <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                                <Lock className="w-3 h-3" />
                                Acceso Protegido
                            </div>
                        </button>
                    </div>
                ) : (
                    /* Password Entry */
                    <div className="max-w-md mx-auto">
                        <div className="glass-panel-heavy rounded-2xl p-8">
                            <div className="flex items-center gap-4 mb-6">
                                <button
                                    onClick={() => { setSelectedRole(null); setPassword(''); setError(false); }}
                                    className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
                                >
                                    <ChevronRight className="w-5 h-5 text-slate-400 rotate-180" />
                                </button>
                                <div className="flex items-center gap-3">
                                    <div className={clsx(
                                        "w-10 h-10 rounded-xl flex items-center justify-center",
                                        selectedRole === 'teacher' ? "bg-amber-500/20" : "bg-emerald-500/20"
                                    )}>
                                        {selectedRole === 'teacher'
                                            ? <BookOpen className="w-5 h-5 text-amber-400" />
                                            : <Activity className="w-5 h-5 text-emerald-400" />
                                        }
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold text-white">
                                            {selectedRole === 'teacher' ? 'Acceso Docente' : 'Acceso Estudiante'}
                                        </h2>
                                        <p className="text-[10px] text-slate-500 uppercase tracking-wider">Ingresa tu contraseña</p>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="relative">
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                                        className={clsx(
                                            "w-full bg-slate-950/50 border rounded-xl p-4 text-sm text-white focus:outline-none transition-all pr-12",
                                            error ? "border-red-500 shake" : "border-slate-700/50 focus:border-cyan-500/50"
                                        )}
                                        placeholder="Contraseña..."
                                        autoFocus
                                    />
                                    <button
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                                    >
                                        <Eye className="w-5 h-5" />
                                    </button>
                                </div>

                                {/* Password Hint */}
                                <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-2 flex items-center justify-between text-xs transition-opacity hover:bg-slate-800">
                                    <span className="text-slate-400">Contraseña asignada:</span>
                                    <code className="bg-black/30 px-2 py-0.5 rounded text-cyan-300 font-mono select-all">
                                        {selectedRole === 'teacher' ? TEACHER_PASSWORD : STUDENT_PASSWORD}
                                    </code>
                                </div>

                                {error && (
                                    <p className="text-red-400 text-xs flex items-center gap-1">
                                        <XCircle className="w-3 h-3" /> Contraseña incorrecta
                                    </p>
                                )}

                                <button
                                    onClick={handleLogin}
                                    className={clsx(
                                        "w-full py-4 font-bold rounded-xl transition-colors flex items-center justify-center gap-2 text-black",
                                        selectedRole === 'teacher'
                                            ? "bg-amber-500 hover:bg-amber-400"
                                            : "bg-emerald-500 hover:bg-emerald-400"
                                    )}
                                >
                                    <Unlock className="w-5 h-5" />
                                    Ingresar
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div className="text-center mt-12">
                    <p className="text-slate-600 text-xs font-mono">
                        DronFlyLabs v4.3.0 • Licencia Educativa
                    </p>
                </div>
            </div>
        </div>
    );
}

// --- Component: ControlPanel (Educational Version) ---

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
    // Educational props
    studentParams: StudentParameters;
    setStudentParams: (params: StudentParameters) => void;
    validationResult: ValidationResult | null;
    onValidate: () => void;
    weather: WeatherData | null;
    weatherLoading: boolean;
    metrics: FlightMetrics;
    // Role-based UI
    userRole: UserRole;
    onSaveParams?: () => void;
    onResetParams?: () => void;
}

function ControlPanel({
    camera, setCamera, mission, setMission, onSimulate, onStop, isSimulating, crashed, onSearch, locationLocked, onToggleLock, is3D, onToggleView, flightTime, onFileUpload,
    studentParams, setStudentParams, validationResult, onValidate, weather, weatherLoading, metrics, userRole,
    onSaveParams, onResetParams
}: ControlPanelProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [formulasOpen, setFormulasOpen] = useState(false);

    const handleCameraChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const selected = CAMERAS.find(c => c.name === e.target.value);
        if (selected) setCamera(selected);
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        onSearch(searchQuery);
    };

    const isMissionTooLong = flightTime > MAX_FLIGHT_TIME;
    const canSimulate = validationResult?.isValid && !isMissionTooLong && weather?.isFlightSafe !== false;

    const getFieldError = (field: keyof StudentParameters): ValidationError | undefined => {
        return validationResult?.errors.find(e => e.field === field);
    };

    const updateStudentParam = (field: keyof StudentParameters, value: string) => {
        setStudentParams({ ...studentParams, [field]: value });
    };

    return (
        <div className="absolute left-6 top-6 bottom-6 w-[420px] flex flex-col z-10 pointer-events-none">
            {/* Header */}
            <div className="glass-panel-heavy rounded-2xl p-4 mb-3 pointer-events-auto">
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-gradient-to-br from-cyan-500/20 to-purple-500/20 rounded-lg border border-cyan-500/20">
                        <Plane className="w-6 h-6 text-cyan-400" />
                    </div>
                    <div className="flex-1">
                        <div className="flex justify-between items-start">
                            <div>
                                <h1 className="text-xl font-bold tracking-tight text-white/90">DronFlyLabs</h1>
                                <p className="text-[9px] text-amber-400 font-medium tracking-tight">
                                    🎓 Modo Educativo - Calculadora de Parámetros
                                </p>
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
                        <div className="flex items-center gap-2 mt-1">
                            <span className={clsx("w-2 h-2 rounded-full", crashed ? "bg-red-500 animate-ping" : "bg-cyan-500 animate-pulse")}></span>
                            <p className={clsx("text-[10px] uppercase tracking-widest font-semibold", crashed ? "text-red-400" : "text-cyan-300")}>
                                {crashed ? "¡COLISIÓN DETECTADA!" : locationLocked ? "Sistema Listo" : "Selecciona ubicación..."}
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

            {/* Main Panel */}
            <div className="glass-panel rounded-2xl flex-1 overflow-y-auto pointer-events-auto custom-scrollbar">
                <div className="p-4 space-y-4">
                    {/* Weather Panel */}
                    <WeatherPanel weather={weather} isLoading={weatherLoading} />

                    {/* Camera Selection */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 pb-2 tech-border-b">
                            <CameraIcon className="w-4 h-4 text-cyan-400" />
                            <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-100">Sensor/Cámara</h2>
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

                        <div className="grid grid-cols-4 gap-2 text-[10px] font-mono">
                            <div className="bg-slate-950/30 p-2 rounded-lg border border-white/5 text-center">
                                <div className="text-slate-500 uppercase mb-1">Sensor</div>
                                <div className="text-cyan-300 font-bold">{camera.sensorWidth}mm</div>
                            </div>
                            <div className="bg-slate-950/30 p-2 rounded-lg border border-white/5 text-center">
                                <div className="text-slate-500 uppercase mb-1">Focal</div>
                                <div className="text-cyan-300 font-bold">{camera.focalLength}mm</div>
                            </div>
                            <div className="bg-slate-950/30 p-2 rounded-lg border border-white/5 text-center">
                                <div className="text-slate-500 uppercase mb-1">Ancho</div>
                                <div className="text-cyan-300 font-bold">{camera.imageWidthPx}px</div>
                            </div>
                            <div className="bg-slate-950/30 p-2 rounded-lg border border-white/5 text-center">
                                <div className="text-slate-500 uppercase mb-1">Alto</div>
                                <div className="text-cyan-300 font-bold">{camera.imageHeightPx}px</div>
                            </div>
                        </div>
                    </div>

                    {/* File Upload */}
                    <div className="pt-2">
                        <label className="flex items-center justify-center gap-2 w-full p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 border-dashed rounded-lg cursor-pointer transition-colors group">
                            <Upload className="w-4 h-4 text-slate-400 group-hover:text-cyan-400 transition-colors" />
                            <span className="text-xs text-slate-400 group-hover:text-cyan-300 transition-colors">Cargar Área (KMZ / SHP)</span>
                            <input type="file" className="hidden" accept=".kml,.kmz,.shp,.zip" onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) onFileUpload(file);
                            }} />
                        </label>
                    </div>

                    {/* Formula Reference Panel - Hidden for Teachers */}
                    {userRole !== 'teacher' && (
                        <FormulaPanel isOpen={formulasOpen} onToggle={() => setFormulasOpen(!formulasOpen)} />
                    )}

                    {/* Conditional UI based on role */}
                    {userRole === 'teacher' ? (
                        /* TEACHER VIEW: Automatic Configuration Sliders */
                        <div className="space-y-3">
                            <div className="flex items-center gap-2 pb-2 tech-border-b">
                                <Settings className="w-4 h-4 text-amber-400" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-amber-100">Configuración de Escenario</h2>
                            </div>

                            <div className="bg-gradient-to-r from-amber-900/10 to-transparent p-3 rounded-lg border border-amber-500/20 mb-3">
                                <p className="text-[10px] text-amber-200">
                                    <strong>Modo Docente:</strong> Configure los parámetros de la misión. Los estudiantes deberán calcular estos valores utilizando las fórmulas de fotogrametría.
                                </p>
                            </div>

                            <div className="space-y-3">
                                {[
                                    { label: 'Altitud de Vuelo', val: mission.altitude, set: (v: number) => setMission({ ...mission, altitude: v }), min: 30, max: 250, unit: 'm' },
                                    { label: 'Ancho del Área', val: mission.areaWidth, set: (v: number) => setMission({ ...mission, areaWidth: v }), min: 50, max: 2000, unit: 'm' },
                                    { label: 'Largo del Área', val: mission.areaHeight, set: (v: number) => setMission({ ...mission, areaHeight: v }), min: 50, max: 2000, unit: 'm' },
                                    { label: 'Ángulo de Grilla', val: mission.gridAngle, set: (v: number) => setMission({ ...mission, gridAngle: v }), min: 0, max: 360, unit: '°' },
                                    { label: 'Traslape Frontal', val: mission.frontOverlap, set: (v: number) => setMission({ ...mission, frontOverlap: v }), min: 20, max: 90, unit: '%' },
                                    { label: 'Traslape Lateral', val: mission.sideOverlap, set: (v: number) => setMission({ ...mission, sideOverlap: v }), min: 20, max: 90, unit: '%' },
                                    { label: 'Velocidad de Vuelo', val: mission.speed, set: (v: number) => setMission({ ...mission, speed: v }), min: 2, max: 20, unit: 'm/s' },
                                ].map((input) => (
                                    <div key={input.label}>
                                        <div className="flex justify-between text-xs mb-1 items-center">
                                            <label className="text-slate-400 uppercase tracking-wide font-medium text-[10px]">{input.label}</label>
                                            <span className="font-mono text-amber-300 bg-amber-950/30 px-2 rounded text-[10px]">{input.val}{input.unit}</span>
                                        </div>
                                        <input
                                            type="range" min={input.min} max={input.max} step={input.label.includes('Ángulo') ? "5" : "10"}
                                            value={input.val}
                                            onChange={(e) => input.set(Number(e.target.value))}
                                            className="scifi-input-range"
                                            disabled={isSimulating}
                                        />
                                    </div>
                                ))}
                            </div>

                            {/* Display calculated metrics for teacher reference */}
                            <div className="mt-4 p-3 bg-slate-900/50 rounded-xl border border-slate-700/30">
                                <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-2 font-bold">Valores Calculados (Referencia)</div>
                                <div className="grid grid-cols-2 gap-2 text-[10px]">
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">GSD:</span>
                                        <span className="text-cyan-300 font-mono">{metrics.gsd.toFixed(2)} cm/px</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">Fotos:</span>
                                        <span className="text-cyan-300 font-mono">{metrics.totalPhotos}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">Esp. Líneas:</span>
                                        <span className="text-cyan-300 font-mono">{metrics.lineSpacing.toFixed(1)} m</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">Tiempo:</span>
                                        <span className="text-cyan-300 font-mono">{Math.round(metrics.flightTime)} min</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        /* STUDENT VIEW: Manual Calculation Inputs */
                        <div className="space-y-3">
                            <div className="flex items-center gap-2 pb-2 tech-border-b">
                                <Activity className="w-4 h-4 text-emerald-400" />
                                <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-100">Cálculos del Estudiante</h2>
                            </div>

                            <div className="bg-gradient-to-r from-emerald-900/10 to-transparent p-3 rounded-lg border border-emerald-500/20 mb-3">
                                <p className="text-[10px] text-emerald-200">
                                    <strong>Instrucciones:</strong> Usando los datos del sensor y los parámetros de misión, calcula los valores correctos y completa los campos a continuación.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <StudentInputField
                                    label="GSD Esperado"
                                    value={studentParams.expectedGSD}
                                    onChange={(v) => updateStudentParam('expectedGSD', v)}
                                    unit="cm/px"
                                    error={getFieldError('expectedGSD')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Altitud (verificar)"
                                    value={studentParams.calculatedAltitude}
                                    onChange={(v) => updateStudentParam('calculatedAltitude', v)}
                                    unit="m"
                                    error={getFieldError('calculatedAltitude')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Traslape Frontal"
                                    value={studentParams.frontOverlap}
                                    onChange={(v) => updateStudentParam('frontOverlap', v)}
                                    unit="%"
                                    error={getFieldError('frontOverlap')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Traslape Lateral"
                                    value={studentParams.sideOverlap}
                                    onChange={(v) => updateStudentParam('sideOverlap', v)}
                                    unit="%"
                                    error={getFieldError('sideOverlap')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Espaciado Líneas"
                                    value={studentParams.lineSpacing}
                                    onChange={(v) => updateStudentParam('lineSpacing', v)}
                                    unit="m"
                                    error={getFieldError('lineSpacing')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Espaciado Fotos"
                                    value={studentParams.photoSpacing}
                                    onChange={(v) => updateStudentParam('photoSpacing', v)}
                                    unit="m"
                                    error={getFieldError('photoSpacing')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Número de Fotos"
                                    value={studentParams.expectedPhotos}
                                    onChange={(v) => updateStudentParam('expectedPhotos', v)}
                                    unit=""
                                    error={getFieldError('expectedPhotos')}
                                    disabled={isSimulating}
                                />
                                <StudentInputField
                                    label="Tiempo de Vuelo"
                                    value={studentParams.expectedFlightTime}
                                    onChange={(v) => updateStudentParam('expectedFlightTime', v)}
                                    unit="min"
                                    error={getFieldError('expectedFlightTime')}
                                    disabled={isSimulating}
                                />
                            </div>
                        </div>
                    )}

                    {/* Validation Result */}
                    {validationResult && (
                        <div className={clsx(
                            "p-3 rounded-xl border",
                            validationResult.isValid
                                ? "bg-emerald-500/10 border-emerald-500/30"
                                : "bg-red-500/10 border-red-500/30"
                        )}>
                            <div className="flex items-center gap-2 mb-2">
                                {validationResult.isValid
                                    ? <CheckCircle className="w-5 h-5 text-emerald-400" />
                                    : <XCircle className="w-5 h-5 text-red-400" />
                                }
                                <span className={clsx(
                                    "font-bold text-sm",
                                    validationResult.isValid ? "text-emerald-300" : "text-red-300"
                                )}>
                                    {validationResult.isValid ? "¡Cálculos Correctos!" : "Errores Detectados"}
                                </span>
                                <span className={clsx(
                                    "ml-auto text-lg font-bold font-mono",
                                    validationResult.score >= 80 ? "text-emerald-400" :
                                        validationResult.score >= 50 ? "text-amber-400" : "text-red-400"
                                )}>
                                    {validationResult.score}%
                                </span>
                            </div>

                            {validationResult.errors.length > 0 && (
                                <div className="space-y-1 mt-2">
                                    {validationResult.errors.slice(0, 3).map((err, i) => (
                                        <div key={i} className="text-[10px] text-red-200 bg-red-500/10 p-2 rounded">
                                            <strong>{err.message}</strong>
                                            <div className="text-red-300/70 mt-0.5">{err.hint}</div>
                                        </div>
                                    ))}
                                    {validationResult.errors.length > 3 && (
                                        <div className="text-[10px] text-red-300 opacity-70">
                                            ... y {validationResult.errors.length - 3} errores más
                                        </div>
                                    )}
                                </div>
                            )}

                            {validationResult.warnings.length > 0 && (
                                <div className="mt-2 space-y-1">
                                    {validationResult.warnings.map((warn, i) => (
                                        <div key={i} className="text-[9px] text-amber-200 bg-amber-500/10 p-1.5 rounded">
                                            ⚠️ {warn}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Action Buttons */}
                <div className="p-4 pt-0 space-y-3">
                    {isMissionTooLong && (
                        <div className="bg-red-500/10 border border-red-500/30 p-3 rounded-xl flex items-start gap-2 animate-pulse">
                            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                            <p className="text-[10px] text-red-200">Batería Insuficiente: La misión supera los {MAX_FLIGHT_TIME} min permitidos.</p>
                        </div>
                    )}

                    {weather && !weather.isFlightSafe && (
                        <div className="bg-orange-500/10 border border-orange-500/30 p-3 rounded-xl flex items-start gap-2">
                            <Cloud className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                            <p className="text-[10px] text-orange-200">Condiciones meteorológicas adversas. Revisa el panel de clima.</p>
                        </div>
                    )}

                    {userRole === 'teacher' ? (
                        <div className="flex gap-2">
                            <button
                                onClick={onSaveParams}
                                className="flex-1 py-3 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all border bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30"
                            >
                                <CheckCircle className="w-4 h-4" /> Guardar Parámetros
                            </button>
                            <button
                                onClick={onResetParams}
                                className="flex-1 py-3 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all border bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700 hover:text-white"
                            >
                                <RefreshCw className="w-4 h-4" /> Reiniciar
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="flex gap-2">
                                <button
                                    onClick={onValidate}
                                    disabled={isSimulating}
                                    className="flex-1 py-3 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all border bg-amber-600/20 border-amber-500/50 text-amber-300 hover:bg-amber-500/30"
                                >
                                    <CheckCircle className="w-4 h-4" /> Verificar Cálculos
                                </button>
                            </div>

                            <div className="flex gap-2">
                                <button
                                    onClick={() => { if (!locationLocked) onToggleLock(); onSimulate(); }}
                                    disabled={(isSimulating && !crashed) || !canSimulate}
                                    className={clsx(
                                        "flex-1 py-4 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all border",
                                        crashed ? 'bg-red-900 border-red-500 text-red-100 hover:bg-red-800' :
                                            isSimulating ? 'bg-slate-800 border-slate-700 text-slate-500' :
                                                !canSimulate ? 'bg-slate-900 border-slate-800 text-slate-600 grayscale cursor-not-allowed' :
                                                    'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 border-cyan-400 text-white shadow-[0_0_15px_rgba(6,182,212,0.3)]'
                                    )}
                                >
                                    {crashed ? <><RefreshCw className="w-4 h-4" /> Reintentar</> :
                                        isSimulating ? <><RefreshCw className="w-4 h-4 animate-spin" /> En Vuelo...</> :
                                            <><Play className="w-4 h-4 fill-current" /> Iniciar Simulación</>}
                                </button>
                            </div>
                        </>
                    )}
                    {isSimulating && !crashed && (
                        <button onClick={onStop} className="px-5 rounded-xl bg-red-600/20 border border-red-500/50 text-red-400 hover:bg-red-500/40 transition-all">
                            <Square className="w-4 h-4 fill-current" />
                        </button>
                    )}
                </div>
            </div>
        </div>

    );
}

// --- Component: HUD (Educational Version) ---

interface HUDProps {
    metrics: FlightMetrics;
    crashed: boolean;
    locationLocked: boolean;
    isSampling: boolean;
    simTime: number;
    mission: MissionParams;
    studentParams: StudentParameters;
    validationResult: ValidationResult | null;
    userRole: UserRole;
}

function HUD({ metrics, crashed, locationLocked, isSampling, simTime, mission, studentParams, validationResult, userRole }: HUDProps) {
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

    // Helper to compare student value with actual
    const CompareValue = ({ label, studentVal, actualVal, unit, icon: Icon }: {
        label: string;
        studentVal: string;
        actualVal: number;
        unit: string;
        icon?: React.ComponentType<{ className?: string }>;
    }) => {
        const parsed = parseFloat(studentVal);
        const hasValue = studentVal.trim() !== '';
        // Only show validation feedback if validationResult is present (user clicked Verify)
        const showFeedback = validationResult !== null;

        const isCorrect = showFeedback && hasValue && !isNaN(parsed) && Math.abs(parsed - actualVal) / actualVal <= 0.1;
        const isClose = showFeedback && hasValue && !isNaN(parsed) && Math.abs(parsed - actualVal) / actualVal <= 0.15 && !isCorrect;

        return (
            <div className="space-y-1">
                <div className="flex items-center gap-1 text-[9px] uppercase text-slate-500 font-bold tracking-wider">
                    {Icon && <Icon className="w-3 h-3" />}
                    {label}
                </div>
                <div className="flex items-baseline gap-2">
                    <div className={clsx(
                        "text-lg font-bold font-mono",
                        (!hasValue || !showFeedback) ? "text-slate-100" :
                            isCorrect ? "text-emerald-400" :
                                isClose ? "text-amber-400" : "text-red-400"
                    )}>
                        {hasValue ? parsed.toFixed(1) : "---"}
                    </div>
                    <span className="text-[9px] text-slate-500">{unit}</span>
                    {hasValue && showFeedback && (
                        <span className={clsx(
                            "text-[8px] px-1.5 py-0.5 rounded font-bold",
                            isCorrect ? "bg-emerald-500/20 text-emerald-400" :
                                isClose ? "bg-amber-500/20 text-amber-400" : "bg-red-500/20 text-red-400"
                        )}>
                            {isCorrect ? "✓" : isClose ? "≈" : "✗"}
                        </span>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className="absolute right-6 top-6 z-10 pointer-events-none space-y-4">
            {/* Live Simulation Telemetry */}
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

            {/* Right Side Panel - Dynamic based on Role */}
            {userRole === 'teacher' ? (
                /* Teacher Panel: Automatic Mission Parameters */
                <div className="glass-panel-heavy rounded-2xl p-5 w-80 pointer-events-auto shadow-xl">
                    <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                        <div className="flex items-center gap-2 text-cyan-400">
                            <Sliders className="w-4 h-4" />
                            <h2 className="text-xs font-bold uppercase tracking-widest">Parámetros de Vuelo</h2>
                        </div>
                        {isSampling && (
                            <span className="text-[9px] text-cyan-400 bg-cyan-500/10 px-2 rounded-full font-bold border border-cyan-500/20 animate-pulse flex items-center gap-1">
                                <RefreshCw className="w-3 h-3 animate-spin" /> RELIEVE
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider">GSD Calculado</div>
                            <div className="text-lg font-bold font-mono text-cyan-400">{metrics.gsd.toFixed(2)} <span className="text-[9px] text-slate-500">cm/px</span></div>
                        </div>
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider">Altitud</div>
                            <div className="text-lg font-bold font-mono text-white">{mission.altitude} <span className="text-[9px] text-slate-500">m</span></div>
                        </div>
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider">Esp. Líneas</div>
                            <div className="text-lg font-bold font-mono text-white">{metrics.lineSpacing.toFixed(1)} <span className="text-[9px] text-slate-500">m</span></div>
                        </div>
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider">Esp. Fotos</div>
                            <div className="text-lg font-bold font-mono text-white">{metrics.photoSpacing.toFixed(1)} <span className="text-[9px] text-slate-500">m</span></div>
                        </div>
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider flex items-center gap-1"><CameraIcon className="w-3 h-3" /> Total Fotos</div>
                            <div className="text-lg font-bold font-mono text-white">{metrics.totalPhotos} <span className="text-[9px] text-slate-500">img</span></div>
                        </div>
                        <div className="space-y-1">
                            <div className="text-[9px] uppercase text-slate-500 font-bold tracking-wider flex items-center gap-1"><Battery className="w-3 h-3" /> Tiempo</div>
                            <div className="text-lg font-bold font-mono text-white">{metrics.flightTime.toFixed(1)} <span className="text-[9px] text-slate-500">min</span></div>
                        </div>
                    </div>
                </div>
            ) : (
                /* Student Panel: Manual Calculation Validation */
                <div className="glass-panel-heavy rounded-2xl p-5 w-80 pointer-events-auto shadow-xl">
                    <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                        <div className="flex items-center gap-2 text-emerald-400">
                            <BookOpen className="w-4 h-4" />
                            <h2 className="text-xs font-bold uppercase tracking-widest">Cálculos del Estudiante</h2>
                        </div>
                        <div className="flex items-center gap-2">
                            {isSampling && (
                                <span className="text-[9px] text-cyan-400 bg-cyan-500/10 px-2 rounded-full font-bold border border-cyan-500/20 animate-pulse flex items-center gap-1">
                                    <RefreshCw className="w-3 h-3 animate-spin" /> RELIEVE
                                </span>
                            )}
                            {validationResult && (
                                <span className={clsx(
                                    "text-[9px] px-2 py-0.5 rounded-full font-bold",
                                    validationResult.score >= 80 ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" :
                                        validationResult.score >= 50 ? "bg-amber-500/20 text-amber-400 border border-amber-500/30" :
                                            "bg-red-500/20 text-red-400 border border-red-500/30"
                                )}>
                                    {validationResult.score}%
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <CompareValue label="GSD" studentVal={studentParams.expectedGSD} actualVal={metrics.gsd} unit="cm/px" />
                        <CompareValue label="Altitud" studentVal={studentParams.calculatedAltitude} actualVal={mission.altitude} unit="m" />
                        <CompareValue label="Esp. Líneas" studentVal={studentParams.lineSpacing} actualVal={metrics.lineSpacing} unit="m" />
                        <CompareValue label="Esp. Fotos" studentVal={studentParams.photoSpacing} actualVal={metrics.photoSpacing} unit="m" />
                        <CompareValue label="Total Fotos" studentVal={studentParams.expectedPhotos} actualVal={metrics.totalPhotos} unit="IMG" icon={CameraIcon} />
                        <CompareValue label="Tiempo" studentVal={studentParams.expectedFlightTime} actualVal={metrics.flightTime} unit="min" icon={Battery} />
                    </div>

                    {/* Validation Summary */}
                    {validationResult && (
                        <div className={clsx(
                            "mt-4 p-3 rounded-xl text-xs border",
                            validationResult.score === 100 ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" :
                                "bg-slate-900/50 border-slate-700/50 text-slate-400"
                        )}>
                            <div className="flex items-center gap-2 mb-2 font-bold">
                                {validationResult.score === 100 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                                {validationResult.score === 100 ? "¡Cálculos Perfectos!" : `Errores detectados: ${validationResult.errors.length}`}
                            </div>
                            {validationResult.errors.length > 0 && (
                                <ul className="space-y-1 list-disc pl-4 text-[10px]">
                                    {validationResult.errors.slice(0, 3).map((err, i) => (
                                        <li key={i}>{err.message}</li>
                                    ))}
                                    {validationResult.errors.length > 3 && <li>...y {validationResult.errors.length - 3} más</li>}
                                </ul>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Area Summary Box */}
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

            {/* Educational Tips */}
            <div className="glass-panel rounded-xl p-4 w-80 pointer-events-auto border-l-4 border-l-amber-500">
                <div className="flex gap-3">
                    <Info className="w-5 h-5 text-amber-500 shrink-0" />
                    <p className="text-xs text-slate-300">
                        <strong className="text-amber-500 block mb-1">💡 Consejo Educativo:</strong>
                        {!locationLocked ? "Selecciona una ubicación y bloquéala para comenzar tus cálculos." :
                            !validationResult ? "Usa las fórmulas de referencia para calcular los parámetros correctos." :
                                validationResult.isValid ? "¡Parámetros correctos! Puedes iniciar la simulación." :
                                    "Revisa las fórmulas y corrige los valores marcados en rojo."}
                    </p>
                </div>
            </div>
        </div>
    );
}

// --- Component: MapViewer ---

interface MapViewerProps {
    mission: MissionParams;
    gridWaypoints: Cesium.Cartesian3[];
    rthPoint: Cesium.Cartesian3 | null;
    dronePosition: Cesium.Cartesian3 | null;
    footprint: { width: number; height: number };
    targetLocation: Cesium.Cartesian3 | null;
    crashed: boolean;
    locationLocked: boolean;
    is3D: boolean;
    photoPoints?: Cesium.Cartesian3[];
    onCameraChange?: (center: Cesium.Cartesian3) => void;
    dataSources: Cesium.DataSource[];
    isSimulating: boolean;
    flyToTarget: Cesium.Cartesian3 | null;
    droneHeading: number;
}

function MapViewer({
    mission, gridWaypoints, rthPoint, dronePosition, footprint, crashed, locationLocked, is3D, photoPoints = [], onCameraChange, dataSources, isSimulating, flyToTarget, droneHeading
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

    // Fly to target location when requested (Search)
    useEffect(() => {
        if (flyToTarget && viewerRef.current) {
            // Add height to flyToTarget to avoid crashing into ground
            const carto = Cesium.Cartographic.fromCartesian(flyToTarget);
            const dest = Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, carto.height + 2000);

            viewerRef.current.camera.flyTo({
                destination: dest,
                duration: 2.5,
                orientation: {
                    heading: 0,
                    pitch: Cesium.Math.toRadians(-90),
                    roll: 0
                }
            });
        }
    }, [flyToTarget]);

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
        if (gridWaypoints.length > 0 && viewerRef.current && !initialZoomDone.current) {
            const boundingSphere = Cesium.BoundingSphere.fromPoints(gridWaypoints);
            viewerRef.current.camera.flyToBoundingSphere(boundingSphere, {
                duration: 2.5,
                offset: new Cesium.HeadingPitchRange(0, is3D ? Cesium.Math.toRadians(-45) : Cesium.Math.toRadians(-90), boundingSphere.radius * (is3D ? 4.0 : 3.0))
            });
            initialZoomDone.current = true;
        }
    }, [gridWaypoints, is3D]);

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

    // Follow drone during simulation (FPV-like camera view)
    // Follow drone during simulation (FPV-like camera view)
    useEffect(() => {
        if (viewerRef.current && isSimulating && dronePosition && !crashed) {
            const viewer = viewerRef.current;

            // Camera chases from behind
            const cameraDistance = 80;

            // Use dynamic drone heading
            const heading = droneHeading;

            // Smoothly look at drone position
            viewer.camera.lookAt(
                dronePosition,
                new Cesium.HeadingPitchRange(
                    heading,
                    Cesium.Math.toRadians(-50), // Looking down-forward ("Frontal hacia el suelo")
                    cameraDistance
                )
            );
        }
    }, [dronePosition, isSimulating, crashed, droneHeading]);

    // Reset camera when simulation ends
    // Reset camera when simulation ends
    const wasSimulatingRef = useRef(false);
    useEffect(() => {
        if (viewerRef.current && !isSimulating && wasSimulatingRef.current && gridWaypoints.length > 0) {
            const viewer = viewerRef.current;
            // Unlock the camera from lookAt mode
            viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);

            // Fly back to overview
            const boundingSphere = Cesium.BoundingSphere.fromPoints(gridWaypoints);
            viewer.camera.flyToBoundingSphere(boundingSphere, {
                duration: 1.5,
                offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-45), boundingSphere.radius * 3.5)
            });
        }
        wasSimulatingRef.current = isSimulating;
    }, [isSimulating, gridWaypoints]);

    // Handle Search FlyTo
    useEffect(() => {
        if (viewerRef.current && flyToTarget) {
            const viewer = viewerRef.current;
            const boundingSphere = new Cesium.BoundingSphere(flyToTarget, 0);
            viewer.camera.flyToBoundingSphere(boundingSphere, {
                duration: 2.0,
                offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-90), 2000)
            });
        }
    }, [flyToTarget]);

    // --- 3D Drone Orientation (Inside MapViewer) ---
    const droneOrientation = useMemo(() => {
        if (!dronePosition) return undefined;
        // Adjust heading if needed. Assuming standard GLB orientation (Forward = -Z or +Y).
        // Cesium frame: Heading 0 = North.
        const hpr = new Cesium.HeadingPitchRoll(
            droneHeading,
            0,
            0
        );
        return Cesium.Transforms.headingPitchRollQuaternion(dronePosition, hpr);
    }, [dronePosition, droneHeading]);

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
                <Entity position={dronePosition} orientation={droneOrientation}>
                    {/* Replaced Billboard with 3D Model */}
                    <ModelGraphics
                        uri="/drone.glb"
                        scale={15.0} // Scale adjust for visibility
                        minimumPixelSize={64}
                        runAnimations={true}
                        heightReference={Cesium.HeightReference.NONE}
                        shadows={Cesium.ShadowMode.CAST_ONLY} // Cast shadow on ground, but don't be shadowed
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
    const [mission, setMission] = useState<MissionParams>(INITIAL_MISSION);

    const [isSimulating, setIsSimulating] = useState(false);
    const [crashed, setCrashed] = useState(false);
    const [fullPath, setFullPath] = useState<Cesium.Cartesian3[]>([]);
    const [gridOnlyPath, setGridOnlyPath] = useState<Cesium.Cartesian3[]>([]);
    const [dronePos, setDronePos] = useState<Cesium.Cartesian3 | null>(null);
    const [locationLocked, setLocationLocked] = useState(false);
    const [is3D, setIs3D] = useState(false);
    const [photoSpacing, setPhotoSpacing] = useState(0);
    const [imagerySource, setImagerySource] = useState('sat');
    const [mapMenuOpen, setMapMenuOpen] = useState(false);
    const [centerLocation, setCenterLocation] = useState<Cesium.Cartesian3 | null>(null);
    const [missionLocation, setMissionLocation] = useState<Cesium.Cartesian3 | null>(null);
    const [flyToTarget, setFlyToTarget] = useState<Cesium.Cartesian3 | null>(null);
    const [photoPoints, setPhotoPoints] = useState<Cesium.Cartesian3[]>([]);
    const [isSampling, setIsSampling] = useState(false);
    const [pathDistance, setPathDistance] = useState(0);
    const [simTime, setSimTime] = useState(0);
    const [totalPhotosEstimated, setTotalPhotosEstimated] = useState(0);
    const [pathHeadings, setPathHeadings] = useState<number[]>([]);
    const [droneHeading, setDroneHeading] = useState(0);

    const imageryProvider = useMemo(() => {
        const source = IMAGERY_PROVIDERS.find(p => p.id === imagerySource);
        if (source?.id === 'sat') return undefined;
        return new Cesium.UrlTemplateImageryProvider({ url: source?.url || '' });
    }, [imagerySource]);

    // Educational system state
    const [studentParams, setStudentParams] = useState<StudentParameters>(INITIAL_STUDENT_PARAMS);
    const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
    const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
    const [weatherLoading, setWeatherLoading] = useState(false);

    // User role state (login system)
    const [userRole, setUserRole] = useState<UserRole>('none');

    // Handle login from LoginScreen
    const handleLogin = (role: UserRole) => {
        setUserRole(role);
    };

    // Handle logout
    const handleLogout = () => {
        setUserRole('none');
        // Reset state on logout
        setStudentParams(INITIAL_STUDENT_PARAMS);
        setValidationResult(null);
    };

    // Fetch weather data when location changes
    useEffect(() => {
        const fetchWeather = async () => {
            if (!centerLocation) return;

            setWeatherLoading(true);
            try {
                const carto = Cesium.Cartographic.fromCartesian(centerLocation);
                const lat = Cesium.Math.toDegrees(carto.latitude);
                const lon = Cesium.Math.toDegrees(carto.longitude);
                const weather = await fetchWeatherData(lat, lon);
                setWeatherData(weather);
            } catch (error) {
                console.error('Error fetching weather:', error);
                setWeatherData(null);
            } finally {
                setWeatherLoading(false);
            }
        };

        if (centerLocation) {
            fetchWeather();
        }
    }, [centerLocation]);

    // Sync mission location with center when not locked
    useEffect(() => {
        if (!locationLocked && centerLocation) {
            setMissionLocation(centerLocation);
        }
    }, [centerLocation, locationLocked]);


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
            lineSpacing,
            photoSpacing: pSpacing,
            footprintWidth: footprint.width,
            footprintHeight: footprint.height,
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
        // Try to load saved scenario
        const saved = localStorage.getItem('DRONE_LABS_SCENARIO_V1');
        if (saved) {
            try {
                const data = JSON.parse(saved);
                if (data.mission) setMission(data.mission);
                if (data.camera) setCamera(data.camera);

                // Restore locations (Cartesian3 requires explicit reconstruction)
                if (data.centerLocation) {
                    setCenterLocation(new Cesium.Cartesian3(data.centerLocation.x, data.centerLocation.y, data.centerLocation.z));
                }
                if (data.missionLocation) {
                    setMissionLocation(new Cesium.Cartesian3(data.missionLocation.x, data.missionLocation.y, data.missionLocation.z));
                } else if (data.centerLocation) {
                    // Fallback for migration or partial data
                    setMissionLocation(new Cesium.Cartesian3(data.centerLocation.x, data.centerLocation.y, data.centerLocation.z));
                }

                if (data.locationLocked !== undefined) setLocationLocked(data.locationLocked);

                // If loaded, skip default init
                return;
            } catch (e) {
                console.error("Failed to load scenario:", e);
            }
        }

        // Default initialization if no save found
        const init = Cesium.Cartesian3.fromDegrees(-70.6506, -33.4372, 0);
        setCenterLocation(init);
        setMissionLocation(init);
    }, []);

    useEffect(() => {
        if (!missionLocation) return;
        const grid = generateGrid(missionLocation);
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

                // Calculate headings for each segment
                const headings: number[] = [];
                for (let i = 0; i < terrainAwareFull.length - 1; i++) {
                    const p1 = Cesium.Cartographic.fromCartesian(terrainAwareFull[i]);
                    const p2 = Cesium.Cartographic.fromCartesian(terrainAwareFull[i + 1]);

                    // Calculate bearing
                    const y = Math.sin(p2.longitude - p1.longitude) * Math.cos(p2.latitude);
                    const x = Math.cos(p1.latitude) * Math.sin(p2.latitude) -
                        Math.sin(p1.latitude) * Math.cos(p2.latitude) * Math.cos(p2.longitude - p1.longitude);
                    let brng = Math.atan2(y, x);
                    // Normalize to 0-2PI? Cesium Heading is usually Radians from North.
                    // Math.atan2 returns -PI to PI. This works fine for Cesium HeadingPitchRange.
                    headings.push(brng);
                }
                // Push last heading for the final point
                if (headings.length > 0) headings.push(headings[headings.length - 1]);
                setPathHeadings(headings);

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
    }, [missionLocation, generateGrid, mission.altitude]);

    const requestRef = useRef<number | undefined>(undefined);
    const startTimeRef = useRef<number | undefined>(undefined);
    const lastPhotoDistRef = useRef(0);
    const currentHeadingRef = useRef(0);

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

                // Update heading SMOOTHLY
                let targetHeading = currentHeadingRef.current;
                if (pathHeadings[i] !== undefined) targetHeading = pathHeadings[i];

                let current = currentHeadingRef.current;
                let diff = targetHeading - current;

                // Shortest path interpolation (handle wrap-around)
                while (diff > Math.PI) diff -= 2 * Math.PI;
                while (diff < -Math.PI) diff += 2 * Math.PI;

                // Lerp factor for smooth turn
                current += diff * 0.05;

                currentHeadingRef.current = current;
                setDroneHeading(current);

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
    }, [mission.speed, fullPath, photoSpacing, mission.altitude, pathHeadings]);

    const handleSimulate = () => {
        if (crashed) { setCrashed(false); setPhotoPoints([]); return; }
        setIsSimulating(true);
        setPhotoPoints([]);
        lastPhotoDistRef.current = 0;
        startTimeRef.current = undefined;
        // Start heading correctly
        if (pathHeadings.length > 0) currentHeadingRef.current = pathHeadings[0];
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
                const newPos = Cesium.Cartesian3.fromDegrees(parseFloat(d[0].lon), parseFloat(d[0].lat), 0);
                setCenterLocation(newPos);
                setFlyToTarget(newPos);
                // No forzar bloqueo, permitir al usuario decidir.
                // Si estaba bloqueado, la misión se queda donde estaba. Si no, viaja con la cámara.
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

    const handleValidate = () => {
        const result = validateStudentParameters(studentParams, metrics, camera, mission);
        setValidationResult(result);
        setValidationResult(result);
    };

    const handleSaveParams = () => {
        const data = {
            mission,
            camera,
            centerLocation,
            missionLocation,
            locationLocked
        };
        try {
            localStorage.setItem('DRONE_LABS_SCENARIO_V1', JSON.stringify(data));
            alert("¡Escenario guardado correctamente! Los estudiantes verán esta configuración al ingresar.");
        } catch (e) {
            console.error("Error saving scenario:", e);
            alert("Error al guardar el escenario localmente.");
        }
    };

    const handleResetParams = () => {
        if (confirm("¿Estás seguro de que deseas reiniciar los parámetros? Se borrará la configuración guardada.")) {
            setMission(INITIAL_MISSION);
            setCamera(CAMERAS[0]);
            localStorage.removeItem('DRONE_LABS_SCENARIO_V1');

            // Optional: Reset location too? User might prefer keeping location.
            // Keeping location logic as is for now, just resetting params.
        }
    };

    useEffect(() => () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); }, []);

    // Show login screen if not authenticated
    if (userRole === 'none') {
        return <LoginScreen onLogin={handleLogin} />;
    }

    return (
        <div className="relative h-screen w-screen bg-slate-950 overflow-hidden font-sans">
            {/* Logout button */}
            <button
                onClick={handleLogout}
                className="absolute top-4 right-4 z-30 flex items-center gap-2 px-3 py-2 bg-slate-900/90 border border-slate-700/50 rounded-lg text-xs text-slate-400 hover:text-white hover:border-slate-600 transition-all backdrop-blur-sm"
            >
                <XCircle className="w-4 h-4" />
                Salir ({userRole === 'teacher' ? 'Docente' : 'Estudiante'})
            </button>

            <div className="absolute inset-0 z-0">
                <MapViewer
                    mission={{ ...mission, imageryProvider }}
                    dataSources={dataSources}
                    gridWaypoints={gridOnlyPath}
                    rthPoint={fullPath.length > 0 ? fullPath[0] : null}
                    dronePosition={(isSimulating || crashed) ? (dronePos || (fullPath.length > 0 ? fullPath[0] : null)) : null}
                    footprint={getFootprint(camera, mission.altitude)}
                    targetLocation={missionLocation}
                    crashed={crashed}
                    locationLocked={locationLocked}
                    is3D={is3D} photoPoints={photoPoints}
                    onCameraChange={setCenterLocation}
                    isSimulating={isSimulating}
                    flyToTarget={flyToTarget}
                    droneHeading={droneHeading}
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
                studentParams={studentParams}
                setStudentParams={(p) => { setStudentParams(p); setValidationResult(null); }}
                validationResult={validationResult}
                onValidate={handleValidate}
                weather={weatherData}
                weatherLoading={weatherLoading}
                metrics={metrics}
                userRole={userRole}
                onSaveParams={handleSaveParams}
                onResetParams={handleResetParams}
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
                studentParams={studentParams}
                validationResult={validationResult}
                userRole={userRole}
            />

            <div className="absolute bottom-4 right-6 text-[10px] text-white/30 font-mono z-10 pointer-events-none">
                VER_SIM_PRO_4.2.0 &#8226; <span className="text-cyan-500/50">LICENCIA_EDUCATIVA_AVANZADA</span>
            </div>
        </div>
    );
}

export default App;
