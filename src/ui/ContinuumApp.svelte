<script>
	import {setIcon} from "obsidian";
	import {
		addMonths,
		extractTags,
		formatDateKey,
		formatMonthTitle,
		getActivityLevel,
		getCalendarDays,
		getDateCounts,
		getTagCounts,
		normalizeTagText,
		parseTimeInput,
		startOfMonth,
	} from "./helpers";

	let {
		loadMemos,
		createMemo,
		updateMemo,
		deleteMemo,
		confirmDeleteMemo,
		openMemoSource,
		renderMarkdown,
		registerRefresh,
	} = $props();

	let allMemos = $state([]);
	let selectedDate = $state(null);
	let selectedTag = $state(null);
	let calendarMonth = $state(startOfMonth(new Date()));
	let status = $state("Ready");
	let draft = $state("");
	let draftTime = $state("");
	let editingId = $state(null);
	let editingContent = $state("");

	let filteredMemos = $derived(allMemos.filter((memo) => {
		if (selectedDate && memo.date !== selectedDate) {
			return false;
		}

		if (selectedTag && !extractTags(memo.content).has(selectedTag)) {
			return false;
		}

		return true;
	}));
	let dateCounts = $derived(getDateCounts(allMemos));
	let maxDateCount = $derived(Math.max(0, ...dateCounts.values()));
	let tagCounts = $derived(getTagCounts(allMemos));

	$effect(() => {
		registerRefresh(refresh);
		void refresh();
		return () => registerRefresh(null);
	});

	async function refresh() {
		status = "Loading...";
		try {
			allMemos = await loadMemos();
			updateCountStatus();
		} catch (error) {
			console.error(error);
			allMemos = [];
			status = "Load failed";
		}
	}

	async function submitMemo() {
		const content = draft.trim();
		if (!content) {
			status = "Write something before saving.";
			return;
		}

		status = "Saving...";
		try {
			await createMemo(content, getComposerDate());
			draft = "";
			draftTime = "";
			await refresh();
			status = "Saved";
		} catch (error) {
			console.error(error);
			status = "Save failed";
		}
	}

	async function saveMemoEdit(memo) {
		const content = editingContent.trim();
		if (!content) {
			status = "Memo cannot be empty.";
			return;
		}

		status = "Saving edit...";
		try {
			await updateMemo(memo, content);
			editingId = null;
			editingContent = "";
			await refresh();
			status = "Saved edit";
		} catch (error) {
			console.error(error);
			status = "Edit failed";
		}
	}

	async function removeMemo(memo) {
		if (!await confirmDeleteMemo(memo)) {
			return;
		}

		status = "Deleting...";
		try {
			await deleteMemo(memo);
			if (editingId === memo.id) {
				editingId = null;
				editingContent = "";
			}
			await refresh();
			status = "Deleted";
		} catch (error) {
			console.error(error);
			status = "Delete failed";
		}
	}

	function startEdit(memo) {
		editingId = memo.id;
		editingContent = memo.content;
	}

	function cancelEdit() {
		editingId = null;
		editingContent = "";
		updateCountStatus();
	}

	function selectDate(date) {
		selectedDate = selectedDate === date ? null : date;
		updateCountStatus();
	}

	function selectTag(tag) {
		selectedTag = selectedTag === tag ? null : tag;
		updateCountStatus();
	}

	function updateCountStatus() {
		status = `${filteredMemos.length} / ${allMemos.length} memo${allMemos.length === 1 ? "" : "s"}`;
	}

	function handleComposerKeydown(event) {
		if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
			event.preventDefault();
			void submitMemo();
		}
	}

	function handleEditorKeydown(event, memo) {
		if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
			event.preventDefault();
			void saveMemoEdit(memo);
		}
	}

	function getComposerDate() {
		const now = new Date();
		const date = selectedDate ?? formatDateKey(now);
		const [year, month, day] = date.split("-").map((part) => Number(part));
		if (!year || !month || !day) {
			return now;
		}

		const [hour, minute, second] = draftTime
			? parseTimeInput(draftTime, now)
			: [now.getHours(), now.getMinutes(), now.getSeconds()];

		return new Date(year, month - 1, day, hour, minute, second);
	}

	function icon(node, name) {
		setIcon(node, name);
		return {
			update(nextName) {
				node.replaceChildren();
				setIcon(node, nextName);
			},
		};
	}

	function markdown(node, memo) {
		let currentMemo = memo;
		let disposed = false;

		async function draw() {
			node.replaceChildren();
			await renderMarkdown(node, currentMemo);
			if (disposed) {
				return;
			}

			node.querySelectorAll(".tag").forEach((tagEl) => {
				tagEl.addEventListener("click", (event) => {
					event.preventDefault();
					event.stopPropagation();
					const tag = normalizeTagText(tagEl.textContent ?? "");
					if (tag) {
						selectTag(tag);
					}
				});
			});
		}

		void draw();
		return {
			update(nextMemo) {
				currentMemo = nextMemo;
				void draw();
			},
			destroy() {
				disposed = true;
				node.replaceChildren();
			},
		};
	}
</script>

<div class="continuum-layout">
	<aside class="continuum-sidebar">
		<section class="continuum-calendar">
			<div class="continuum-sidebar-header">
				<div class="continuum-sidebar-title">{formatMonthTitle(calendarMonth)}</div>
				<div class="continuum-sidebar-actions">
					<button
						class="clickable-icon continuum-sidebar-icon"
						type="button"
						aria-label="Previous month"
						onclick={() => calendarMonth = addMonths(calendarMonth, -1)}
						use:icon={"chevron-left"}
					></button>
					<button
						class="clickable-icon continuum-sidebar-icon"
						type="button"
						aria-label="Next month"
						onclick={() => calendarMonth = addMonths(calendarMonth, 1)}
						use:icon={"chevron-right"}
					></button>
				</div>
			</div>

			<div class="continuum-calendar-weekdays">
				{#each ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as weekday}
					<span>{weekday}</span>
				{/each}
			</div>

			<div class="continuum-calendar-grid">
				{#each getCalendarDays(calendarMonth) as day}
					{@const dateKey = formatDateKey(day)}
					{@const memoCount = dateCounts.get(dateKey) ?? 0}
					{@const activityLevel = getActivityLevel(memoCount, maxDateCount)}
					<button
						class:has-memo={activityLevel > 0}
						class:is-current-month={day.getMonth() === calendarMonth.getMonth()}
						class:is-outside-month={day.getMonth() !== calendarMonth.getMonth()}
						class:is-selected={selectedDate === dateKey}
						class="continuum-calendar-day activity-{activityLevel}"
						type="button"
						aria-label={memoCount > 0 ? `${dateKey}, ${memoCount} memo${memoCount === 1 ? "" : "s"}` : dateKey}
						title={memoCount > 0 ? `${dateKey}, ${memoCount} memo${memoCount === 1 ? "" : "s"}` : dateKey}
						onclick={() => selectDate(dateKey)}
					>
						{day.getDate()}
					</button>
				{/each}
			</div>
		</section>

		<section class="continuum-tags">
			<div class="continuum-sidebar-header">
				<div class="continuum-sidebar-title">Tags</div>
			</div>

			{#if tagCounts.length === 0}
				<div class="continuum-sidebar-empty">No tags</div>
			{:else}
				<div class="continuum-tag-list">
					{#each tagCounts as [tag, count]}
						<button
							class="tag continuum-tag"
							class:is-selected={selectedTag === tag}
							type="button"
							onclick={() => selectTag(tag)}
						>
							<span>#{tag}</span>
							<span class="continuum-tag-count">{count}</span>
						</button>
					{/each}
				</div>
			{/if}
		</section>
	</aside>

	<main class="continuum-main">
		<section class="continuum-composer">
			<textarea
				class="continuum-composer-input"
				placeholder="Write a memo..."
				rows="4"
				bind:value={draft}
				onkeydown={handleComposerKeydown}
			></textarea>

			<div class="continuum-composer-actions">
				<div class="continuum-composer-meta">
					<div class="continuum-status">{status}</div>
					<input
						class="continuum-composer-time"
						type="time"
						step="1"
						placeholder="Now"
						aria-label="Memo time"
						bind:value={draftTime}
					/>
				</div>

				<div class="continuum-composer-buttons">
					<button
						class="clickable-icon continuum-refresh"
						type="button"
						aria-label="Refresh memo list"
						onclick={() => void refresh()}
						use:icon={"refresh-cw"}
					></button>
					<button class="mod-cta continuum-submit" type="button" onclick={() => void submitMemo()}>
						Save
					</button>
				</div>
			</div>
		</section>

		<section class="continuum-feed">
			{#if filteredMemos.length === 0}
				<div class="continuum-empty">No memos found.</div>
			{:else}
				{#each filteredMemos as memo (memo.id)}
					<article class="continuum-memo">
						<div class="continuum-memo-meta">
							<span class="continuum-memo-time" title={memo.filePath}>{memo.date} {memo.time}</span>

							<div class="continuum-memo-meta-actions">
								<span class="continuum-memo-source">{memo.sourceFormat === "daily-heading" ? "Daily" : "File"}</span>
								<button
									class="clickable-icon continuum-edit-memo"
									type="button"
									aria-label="Edit memo"
									onclick={() => startEdit(memo)}
									use:icon={"pencil"}
								></button>
								<button
									class="clickable-icon continuum-delete-memo"
									type="button"
									aria-label="Delete memo"
									onclick={() => void removeMemo(memo)}
									use:icon={"trash-2"}
								></button>
								<button
									class="clickable-icon continuum-open-source"
									type="button"
									aria-label="Open source note"
									onclick={() => void openMemoSource(memo)}
									use:icon={"arrow-up-right"}
								></button>
							</div>
						</div>

						{#if editingId === memo.id}
							<div class="continuum-memo-body is-editing">
								<textarea
									class="continuum-inline-editor"
									rows="6"
									bind:value={editingContent}
									onkeydown={(event) => handleEditorKeydown(event, memo)}
								></textarea>
								<div class="continuum-inline-editor-actions">
									<button class="continuum-inline-cancel" type="button" onclick={cancelEdit}>Cancel</button>
									<button class="mod-cta continuum-inline-save" type="button" onclick={() => void saveMemoEdit(memo)}>
										Save
									</button>
								</div>
							</div>
						{:else}
							<div class="continuum-memo-body" use:markdown={memo}></div>
						{/if}
					</article>
				{/each}
			{/if}
		</section>
	</main>
</div>
