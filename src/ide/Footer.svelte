<script lang="ts">
  import { github, label, type Page } from "./catalog";
  let { page, title }: { page?: Page; title: string } = $props();
  let issue = $derived(
    page?.file ? (page.position ? label(page) + ": " : "") + page.title : title,
  );
</script>

<div class="siteFooter">
  <a
    href={github + "/issues/new?template=content.yml&title=" + encodeURIComponent(issue + " - ")}
    target="_blank"
    rel="noopener noreferrer">Suggest a change</a
  >
</div>
