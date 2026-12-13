import type { APIRoute } from "astro";
import { appOrigin } from "../lib/app-origin";
import { robotsResponse } from "../lib/sitemap";

export const GET: APIRoute = ({ request }) => robotsResponse(request.url, appOrigin());
