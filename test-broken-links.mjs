// Re-check the 3 "broken" links with GET instead of HEAD
const urls = [
  "https://twitter.com/intent/tweet?source=https%3A%2F%2Fazgaar.github.io%2FFantasy-Map-Generator&text=%23FantasyMapGenerator%0A%0Ahttps%3A//azgaar.github.io/Fantasy-Map-Generator",
  "http://www.reddit.com/submit?url=https%3A%2F%2Fazgaar.github.io%2FFantasy-Map-Generator",
  "https://www.cdnfonts.com/"
];

for (const url of urls) {
  try {
    const resp = await fetch(url, {method: "GET", redirect: "follow", signal: AbortSignal.timeout(10000)});
    console.log(`[${resp.status}] ${resp.url.substring(0, 80)} (from: ${url.substring(0, 60)})`);
  } catch (e) {
    console.log(`ERROR [${e.message?.substring(0, 50)}]: ${url.substring(0, 60)}`);
  }
}
