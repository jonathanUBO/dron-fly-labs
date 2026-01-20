# Guía: Cómo subir DronFlyLabs a GitHub 🐙

Esta guía explica paso a paso cómo subir tu proyecto a GitHub para que otros docentes puedan revisar el código y el funcionamiento de la aplicación.

## Paso 1: Preparativos Iniciales

1.  **Instalar Git**: Si aún no lo tienes, descárgalo e instálalo desde [git-scm.com](https://git-scm.com/).
2.  **Cuenta en GitHub**: Asegúrate de tener una cuenta en [github.com](https://github.com/).

## Paso 2: Crear el Repositorio en GitHub

1.  Inicia sesión en GitHub.
2.  Haz clic en el botón **"New"** (Nuevo) en la sección de Repositorios.
3.  **Repository name**: Escribe `dron-fly-labs`.
4.  **Public/Private**: Selecciona **Public** (Público) para que tus profesores puedan verlo sin restricciones.
5.  **IMPORTANTE**: No selecciones ninguna de las opciones de "Initialize this repository with..." (README, license, etc.). Queremos un repositorio vacío.
6.  Haz clic en **"Create repository"**.

## Paso 3: Inicializar Git en tu Computadora

Abre una terminal en la carpeta del proyecto y ejecuta los siguientes comandos uno por uno:

1.  **Inicializar el repositorio local**:
    ```bash
    git init
    ```

2.  **Añadir todos los archivos**:
    ```bash
    git add .
    ```
    *(El archivo `.gitignore` se encargará de ignorar automáticamente carpetas pesadas y tus claves privadas en `.env`)*.

3.  **Crear el primer commit**:
    ```bash
    git commit -m "🚀 Entrega Final: DronFlyLabs"
    ```

## Paso 4: Vincular y Subir el Código

En la misma terminal, copia y pega los comandos que te proporciona GitHub en su página (se verán parecidos a estos):

1.  **Cambiar el nombre de la rama principal**:
    ```bash
    git branch -M main
    ```

2.  **Vincular con el servidor de GitHub**:
    *(Reemplaza la URL con la de tu repositorio)*
    ```bash
    git remote add origin https://github.com/tu-usuario/dron-fly-labs.git
    ```

3.  **Subir el código**:
    ```bash
    git push -u origin main
    ```

## Paso 5: Cómo compartir con los Profesores

Una vez terminado el Paso 4, puedes compartir el enlace de tu repositorio (ej. `https://github.com/tu-usuario/dron-fly-labs`).

### Recomendación para Visualización Directa

Si quieres que tus profesores **prueben** la aplicación sin instalar nada:
1.  Ve a [Netlify](https://www.netlify.com/) o [Vercel](https://vercel.com/).
2.  Conecta tu cuenta de GitHub.
3.  Selecciona el repositorio `dron-fly-labs`.
4.  En la configuración de build, asegúrate de añadir tu **VITE_CESIUM_ION_TOKEN** como Variable de Entorno (Environment Variable).
5.  ¡Listo! Tendrás una URL pública para que ellos entren directamente.

---
*Cualquier duda adicional, revisa el archivo README.md del proyecto.*
