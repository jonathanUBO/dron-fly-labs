# Manual de Uso - DronFlyLabs 📘

Este manual detalla los pasos para realizar una simulación de fotogrametría exitosa utilizando **DronFlyLabs**.

## 1. Configuración de la Cámara y Sensor
En el panel izquierdo, selecciona el modelo de dron o cámara que deseas simular.
- **Importante**: Cada cámara tiene parámetros predefinidos (ancho de sensor, focal, megapíxeles) que afectan directamente el **GSD** (tamaño del píxel en el suelo) y la **Huella** (Footprint).
- Los modelos incluyen desde drones comerciales (DJI Mavic 3) hasta sensores profesionales (Sony A7R IV) y alas fijas (WingtraOne).

## 2. Parámetros de la Misión
Ajusta los controles deslizantes para definir tu plan de vuelo:
- **Altitud**: Define la altura de vuelo. A mayor altura, mayor cobertura pero menor resolución (GSD más alto).
- **Traslapes (Frontal y Lateral)**: Crucial para el procesamiento posterior. Los valores típicos son 80/70 para fotogrametría estándar.
- **Dimensiones del Área**: Ajusta el ancho y largo del recuadro de escaneo.
- **Velocidad**: Determina qué tan rápido avanzará el dron en la simulación (afecta el tiempo de vuelo).

## 3. Preparación del Terreno
- **Relieve 3D**: Haz clic en el icono de capas (púrpuras/azules) para alternar entre el modo 3D y 2D. En modo 3D, el dron seguirá la topografía real.
- **Buscador**: Usa la barra de búsqueda para ir a cualquier lugar del mundo (ej. "Cordillera de los Andes").
- **Fijar Ubicación (Candado)**: Cuando el área esté donde deseas, haz clic en el candado para fijar la misión. Esto activará el análisis de terreno ("RELIEVE" en el HUD).

## 4. Ejecución de la Simulación
Haz clic en **"INICIAR MISIÓN"**.
- El dron comenzará a recorrer la cuadrícula blanca.
- **Puntos Amarillos**: Representan la ubicación exacta de cada fotografía tomada.
- **Seguridad (Crashes)**: Si vuelas demasiado bajo para la montaña actual, el simulador detectará una colisión y detendrá la misión.

## 5. Telemetría y Resultados
Durante el vuelo, observa el HUD (pantalla derecha):
- **DIS (Distancia)**: Metros recorridos en la misión actual.
- **AGL (Above Ground Level)**: Altura relativa al suelo. Notarás que se mantiene constante si el "Terrain Following" está activo.
- **GSD**: Calidad de la imagen resultante en cm/px.
- **Imágenes**: Conteo real de fotos capturadas.
- **Almacenamiento**: Estimación de GB necesarios en la tarjeta SD.

## 6. Advertencias y Límites
- **Batería**: Si la misión calculada supera los **25 minutos**, el botón de inicio se bloqueará por seguridad. Reduce el área o aumenta la velocidad.
- **Token Cesium**: El simulador requiere una conexión activa a Cesium Ion para cargar el relieve 3D de alta resolución.

---
*DronFlyLabs - Herramienta de Planificación Aérea Profesional*
<!-- Sync: 2026-03-03 -->
