<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# YouTube Data API v3: llave, cuota y formato de datos

## Contenido
- Cómo sacar la llave
- Dónde va la llave
- Cuánta cuota gasta
- La regla de los 30 días
- Formato de `datos.json` para pegar datos a mano
- Qué hace el análisis

## Cómo sacar la llave

1. Entra a https://console.cloud.google.com con tu cuenta de Google y crea un proyecto (cualquier nombre).
2. Ve a https://console.cloud.google.com/apis/library/youtube.googleapis.com y da clic en «Habilitar».
3. Ve a https://console.cloud.google.com/apis/credentials → «Crear credenciales» → «Clave de API».
4. Abre la clave y en «Restricciones de API» elige solo «YouTube Data API v3». Así, si alguien la ve, no le sirve para
   otra cosa.

Es gratis dentro de la cuota diaria de Google.

## Dónde va la llave

En el archivo `.env` de tu proyecto (en la misma carpeta donde trabajas con Claude):

```text
YOUTUBE_API_KEY=tu-llave-aquí
```

Nunca la pegues en el chat. El script la lee del entorno o del `.env`, la manda en un encabezado (no en la URL) y
nunca la imprime. Revisa que `.env` esté en tu `.gitignore` para no subirla a GitHub.

## Cuánta cuota gasta

Google da una cuota diaria gratuita (10 000 unidades por proyecto al escribir esto; revisa
https://developers.google.com/youtube/v3/determine_quota_cost). El script usa solo llamadas de 1 unidad:

| Llamada | Para qué | Unidades |
|---|---|---|
| `channels` | Nombre, suscriptores (si son públicos) y la lista de subidas | 1 |
| `playlistItems` | Los ids de los últimos videos (hasta 50) | 1 |
| `videos` | Título, fecha, duración, vistas, me gusta y comentarios (hasta 50) | 1 |

Total: **3 unidades por canal**. Por defecto el script no pasa de 60 unidades por corrida (20 canales); si pides más,
no llama y te lo dice. Nunca usa la búsqueda (`search`), que cuesta 100 unidades por llamada.

## La regla de los 30 días

Las políticas de YouTube para desarrolladores piden no guardar datos de la API por más de 30 días sin volver a
consultarlos: https://developers.google.com/youtube/terms/developer-policies
Por eso `datos.json` lleva `consultado` (la fecha) y el análisis avisa si tiene más de 30 días.

## Términos que aceptas al usar la API

Quien usa la YouTube Data API acepta los [Términos de Servicio de YouTube](https://www.youtube.com/t/terms) y la
[Política de Privacidad de Google](https://policies.google.com/privacy). Dilo a la persona la primera vez que configure
su llave. Lo que trae la API se guarda solo en su carpeta, y los nombres de quienes comentan (skill `comentarios`) no
se comparten ni se publican: sirven solo para que ella conteste.

## Formato de `datos.json` para pegar datos a mano

Si no tienes llave, puedes pegar una tabla y Claude la pasa a este formato:

```json
{
  "consultado": "2026-12-12",
  "fuente": "pegado por la persona",
  "unidades": 0,
  "canales": [
    {
      "id": "UC…",
      "nombre": "Nombre del canal",
      "handle": "@canal",
      "suscriptores": null,
      "videos": [
        { "id": "abc", "titulo": "Título", "publicado": "2026-11-02", "duracion_s": 610, "vistas": 4200, "me_gusta": 0, "comentarios": 0 }
      ]
    }
  ]
}
```

`suscriptores`, `me_gusta` y `comentarios` pueden ir en `null` o 0 si no los tienes. `duracion_s` va en segundos.

## Qué hace el análisis

1. Avisa si `consultado` tiene más de 30 días.
2. Aparta los videos con menos de 10 días (todavía están juntando vistas) y los cortos: 60 s o menos es `corto`; de
   61 a 180 s es `quiza-corto` (la API no dice si un video es Short). Se cuentan aparte; con `--cortos incluir` o
   `--cortos solo` cambias eso.
3. Salta los canales con menos de 8 videos útiles y dice cuáles.
4. Calcula la mediana de vistas de cada canal y el **empuje** de cada video: vistas ÷ mediana. Es `destacado` si el
   empuje es 2.5 o más.
5. A cada video le pone su forma de título y su rango de duración (`<5`, `5-10`, `10-20`, `>20` minutos).
6. Cuenta, por forma y por duración, cuántos destacados hay contra cuántos del resto.

Por qué estos valores: 10 días porque un video recién subido aún no es comparable; 8 videos para que un solo video no
mueva la mediana; 2.5 veces porque por debajo de eso un canal chico varía solo por tema o por día; 40 videos por canal
caben en una sola página de la API. Son valores de partida y se cambian con `--madurez`, `--min-videos`, `--minimo` y
`--por-canal`.
