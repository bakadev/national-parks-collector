import type { MetadataRoute } from "next";

/**
 * What message apps call themselves when they fetch a link's preview. Their owners publish these names, except TelegramBot, which is the one seen in practice:
 *   https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
 *   https://developer.twitter.com/en/docs/twitter-for-websites/cards/guides/getting-started
 *   https://api.slack.com/robots
 *   https://support.discord.com/hc/articles/42500550752919-About-Discord-Link-Previews-and-the-Discordbot
 *   https://developers.facebook.com/docs/whatsapp/link-previews
 *   https://www.linkedin.com/robots.txt
 */
const LINK_PREVIEWS = ["facebookexternalhit", "Twitterbot", "Slackbot-LinkExpanding", "Discordbot", "WhatsApp", "LinkedInBot", "TelegramBot"];

/** Search engines may read nothing. Link previews may read shared pages and their pictures, which stay noindex. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", disallow: "/" },
      { userAgent: LINK_PREVIEWS, allow: ["/c/", "/share"], disallow: "/" },
    ],
  };
}
