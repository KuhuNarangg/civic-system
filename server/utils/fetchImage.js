// Fetch a remote image (e.g. a Cloudinary URL) into a Buffer. Isolated in its
// own module so tests can mock it instead of hitting the network.
const fetchImageBuffer = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch image (${res.status})`);
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
};

module.exports = { fetchImageBuffer };
