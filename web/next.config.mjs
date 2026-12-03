/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    const serverUrl = (process.env.SERVER_URL || "http://localhost:5000").replace(/\/$/, "");
    return [
      {
        source: "/api/auth/:path*",
        destination: `${serverUrl}/api/auth/:path*`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${serverUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
