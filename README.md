# DronFlyLabs 🛸

**DronFlyLabs** is a professional-grade 3D simulator for drone photogrammetry missions. Built with **React** and **CesiumJS**, it allows pilots and engineers to plan, visualize, and simulate aerial mapping missions with high topographic precision.

![DronFlyLabs Preview](https://github.com/user-attachments/assets/preview-placeholder)

## 🚀 Key Features

- **3D Terrain Following (AGL)**: The drone maintains a constant *Above Ground Level* altitude by sampling terrain data at 10m resolution.
- **Precision Photogrammetry**: Real-time calculation of **GSD** (Ground Sample Distance), **Sensor Footprint**, and required storage.
- **Live Telemetry (v4.21)**: Real-time monitoring of Distance (DIS), Altitude (AGL), and mission time.
- **Multi-Platform Support**: Presets for DJI Mavic 3, Phantom 4 Pro, Sony A7R IV, WingtraOne, and more.
- **Robust Simulation**: Frame-rate independent photo triggering with position interpolation to ensure zero coverage gaps.
- **Interactive Planning**: Dynamic grid generation with adjustable overlap (Front/Side) and area dimensions.

## 🛠️ Tech Stack

- **Framework**: React 19 (Vite)
- **3D Engine**: CesiumJS & Resium
- **Styling**: Tailwind CSS 4.0
- **Icons**: Lucide React

## 📦 Quick Start

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd drone-photo-sim
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Cesium Ion**:
   Open `src/App.tsx` and insert your [Cesium Ion Access Token](https://ion.cesium.com/):
   ```typescript
   Cesium.Ion.defaultAccessToken = 'YOUR_TOKEN_HERE';
   ```

4. **Run development server**:
   ```bash
   npm run dev
   ```

## 🌍 Despliegue (Deployment)

Para subir esta aplicación a una URL pública, genera la carpeta de producción:
```bash
npm run build
```
Esto creará una carpeta `/dist` con archivos estáticos (HTML/JS/CSS) que puedes subir a servicios como:
- **Netlify / Vercel**: Simplemente arrastra la carpeta `dist`.
- **GitHub Pages**: Configura el repositorio para servir la carpeta `dist`.

## 🐙 Cómo subir a GitHub

Para que otros profesores revisen tu código:

1. **Crea un repositorio** vacío en [GitHub](https://github.com/new).
2. **Inicializa git** en la carpeta de tu proyecto:
   ```bash
   git init
   git add .
   git commit -m "🚀 Initial re-brand to DronFlyLabs"
   ```
3. **Sube el código**:
   ```bash
   git remote add origin https://github.com/tu-usuario/dron-fly-labs.git
   git branch -M main
   git push -u origin main
   ```

*Nota: El archivo `.gitignore` ya está configurado para no subir tu Token privado ni la carpeta `node_modules`.*

## 📄 Licencia

MIT License. Desarrollado por Jonathan Ruiz Apablaza.
<!-- Vercel Trigger: 2026-01-30 -->
