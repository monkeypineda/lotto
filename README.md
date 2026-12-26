# Números del Super Premio

Página con el último sorteo del Loto Super Premio de Honduras, jugadas sugeridas y premio neto (menos 10%).

1. Subí todo a un repositorio **público** de GitHub, incluida la carpeta `.github`.
2. En Netlify: **Add new project → Import an existing project → GitHub** y elegí el repositorio. No hay que cambiar nada.
3. En GitHub: **Actions → Actualizar resultados → Run workflow** para probar la actualización.

GitHub revisa los resultados las noches de sorteo y cada mañana. Si hay cambios, guarda `public/datos.json`. La página lo lee directo de GitHub, así que Netlify no vuelve a publicar ni gasta créditos.
Fuentes: loto.hn (números y premio) y yelu.hn (respaldo). Si cambian su diseño, hay que ajustar `scripts/actualizar.mjs`; GitHub avisa por correo si ninguna responde.

Las sugerencias no aumentan la probabilidad de ganar: cada jugada tiene 1 en 1,107,568.
