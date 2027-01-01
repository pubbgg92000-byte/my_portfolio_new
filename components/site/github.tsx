import { getGithubActivity, relativeTime } from "@/lib/github";
import { profile } from "@/content/profile";

/** The three repositories pushed last, from the public GitHub API, refreshed every six hours. Says so when GitHub does not answer. */
export async function LatestRepos({ count = 3 }: { count?: number }) {
  const data = await getGithubActivity();
  return (
    <div id="github" className="repos">
      <h3>Recently on GitHub</h3>
      {data ? (
        <ul>
          {data.repos.slice(0, count).map((repo) => (
            <li key={repo.name}><a href={repo.html_url} target="_blank" rel="noreferrer">{repo.name}<span className="sr-only"> (opens in new tab)</span></a><span>{repo.language ? `${repo.language}, ` : ""}pushed {relativeTime(repo.pushed_at)}</span></li>
          ))}
        </ul>
      ) : <p>GitHub did not answer just now. <a href={profile.socials.github} target="_blank" rel="noreferrer">Open my profile</a>.</p>}
    </div>
  );
}
