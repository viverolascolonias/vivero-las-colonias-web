// Importación de archivos de texto como cadena (Vite: sufijo ?raw).
declare module "*.md?raw" {
  const contenido: string;
  export default contenido;
}
