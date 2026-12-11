# Korean- and Japanese-language sources on prompting MiniMax H3 (and its Hailuo predecessors)

Current as of 2026-12-10. Records R01–R40 sit under the key question they answer. Each record has seven fields.

**How to read the quotes.** Japanese and Korean quotes are original text, each with an English gloss. When a creator wrote their prompt in English, the English fragment is quoted verbatim. Fragments marked *illustrative* are mine and are not attested in any source.

Nearly every quote was checked by downloading the page and grepping its raw HTML for the exact string. There are three exceptions:
- Text labelled "search snippet" (the arca.live items) comes from search-result text only.
- The README quotes come from the repository's raw README.md.
- Pages that were not downloaded were not re-checked: Qiita pages other than lumichy, ASCII pages 3–5 and docs-relayed items.

**Source reach.** These were opened and checked:
- Japanese: note.com (npaka, synth_brain, ariavisuals, highdrama, stray_dog0012, abechin_t, taka_friday549, th1980, ma_hack_online), ASCII.jp, iPentec, a Hatena blog (takuya-andou), studiodive.info, notenki-lab.com, Qiita, and the Japanese ComfyUI docs.
- Korean: brunch, myip.co.kr, elancer.co.kr, kitpa.org (news), PyTorchKR (discuss.pytorch.kr), carat.im, minimaxh3.co.kr, and a Korean developer's GitHub ComfyUI node.

arca.live returned 403 / Cloudflare and was never opened, so its items come only from search snippets and are labelled that way. These were not reached: Naver blog (crawler blocked), YouTube, X, Zenn and 클리앙.

**Model variants.** Results differ by variant. Each record names the one used where the source says:
- full open weights (H3-Base FL2VA / Ref2VA, 768p-class)
- community Turbo / accelerator LoRAs (4–8 step)
- quantized GGUF / nvfp4 builds
- hosted "H3 Turbo" on Mage.space
- the hosted 2K API

Step and sampler findings do not transfer between these variants.

---

## What do Korean/Japanese communities call the model and when did it appear?

### Takeaway
Both communities call it "MiniMax H3". Korean pages add "하이루오 3.0" / "Hailuo 3.0". Japanese pages mostly use plain "MiniMax H3", with one Qiita guide writing "MiniMax H3 (Hailuo H3)". Hailuo predecessors appear as 하이루오 (KO) and ハイルオ / 海螺 (JA).

Sources give different dates. The announcement is dated 2026-07-31. Japanese press dates the open-weight release to 2026-08-02, and Korean news dates Comfy Org's day-zero ComfyUI support to 2026-08-03 (local time). The license excludes the Republic of Korea, and the hands-on tests found here are almost all Japanese.

### Cited Findings
- A Korean prompt gallery introduces the model as "미니맥스 H3(하이루오 3.0)는 미니맥스가 2026년 7월 31일 공개한 영상 생성 모델입니다" ("MiniMax H3 (Hailuo 3.0) is the video model MiniMax released on 2026-07-31"). The page is dated 2026.07.31. — [carat.im prompt gallery](https://carat.im/prompt-gallery/minimax-h3)
- A Korean brunch essay (2026-09-09) uses "MiniMax H3 (Hailuo 3.0)" and gives a July 31 release. — [brunch @ainote/97](https://brunch.co.kr/@ainote/97)
- Korean IT news (2026-08-04) places H3 as the third generation, after 하이루오 01 and 하이루오 02. It calls H3 MiniMax's first open-weight release, with Comfy Org announcing day-zero ComfyUI support on Aug 3 local time. Search snippet of the article: "H3는 미니맥스가 앞서 선보인 '하이루오(Hailuo) 01'과 '하이루오 02'에 이은 3세대 영상 모델이며, 회사가 가중치를 공개한 형태로 내놓은 것은 이번이 처음이다" ("H3 is the third-generation model after Hailuo 01 and 02, and the first the company has released as weights"). — [kitpa.org news 1795](https://kitpa.org/news/1795)
- The PyTorchKR community post (2026-08-04) is titled "MiniMax, 영상과 음향을 함께 만드는 33B 옴니모달 모델 H3 웨이트 공개 (단, 한국 사용 금지🫠)" ("MiniMax releases weights of H3, a 33B omni-modal model that makes video and sound together (but use in Korea is banned)"). It quotes the license: "“Excluded Territories” means the European Union, the United Kingdom, the **Republic of Korea** and the United States of America." It lists 한국어 (Korean) among the 11 stably supported dialogue languages. — [discuss.pytorch.kr](https://discuss.pytorch.kr/t/minimax-33b-h3/11523)
- ASCII.jp (2026-08-10, column by 新清士) dates the open model to "中国MiniMaxが2日に公開した「MiniMax H3」" ("released by China's MiniMax on the 2nd"; search snippet). Page 4 says use in Japan is fine, while EU/UK/Korea/US use, including showing outputs, needs an application to MiniMax. — [ASCII.jp p1](https://ascii.jp/elem/000/004/426/4426043/), [p4](https://ascii.jp/elem/000/004/426/4426043/4/)
- A Qiita guide (2026-08-11) names it 「MiniMax H3 (Hailuo H3)」 and says the 海螺 AI / Hailuo AI maker 「を正式オープンソース公開しました」 ("officially released it as open source"). The page as downloaded does not contain the "7月31日" date that a search snippet attributed to it. — [Qiita lumichy](https://qiita.com/lumichy/items/d86f7efbed757e5f740f)
- The Japanese name for the predecessor appears as "海螺（ハイルオ/hailuo ai）" in a 2024 note. — [note ma_hack_online](https://note.com/ma_hack_online/n/ned109f88d227)
- Mage.space sells a hosted "MiniMax H3 Turbo". A Japanese reviewer treats it as a separate variant. — [studiodive.info 8668](https://studiodive.info/archives/8668)

### Inferences
- Japanese creators may have done most of the hands-on testing because Japan is not an excluded territory and Korea is. No source states this as the reason.
- Treat 2026-07-31 as the announcement date and 2026-08-02/03 as the open-weight release with ComfyUI support. Sources that say "July 31" or "Aug 2" are describing different events, not contradicting each other.
- Because of the Korean license exclusion, Korean material is mostly news, tool-building (prompt-compiler nodes) and translated galleries. Tested hands-on reports come almost entirely from Japanese creators running local weights.

### Gaps
- No primary MiniMax Korean- or Japanese-language announcement was opened.
- Whether "Hailuo 3.0" is an official MiniMax name or a community label could not be confirmed. One English-language site that was not used as a record insists the official name is "MiniMax H3".

---

## What prompt structures and phrasings do Korean/Japanese creators report working?

### Takeaway
Japanese testers who got clean results did not write prose. They used the official structured format: three fields, `[Shot N]` timestamps, and `(S1)` + `<d>[Language]…</d>` dialogue. Usually an LLM running MiniMax's `h3-prompt-writing` skill generated it from a Japanese or Korean idea.

Korean tool-builders encode the same rules in ComfyUI nodes that translate Korean scene text into English but never translate dialogue. Predecessor-era (Hailuo 02/2.3) Korean tips stress ordering and concrete filming grammar over vague style words.

### Cited Findings

**R01**
- Technique: Write in the official structured layout instead of free prose. For T2V/I2V use the fields `integrated_multimodal_description`, `overall_soundscape` and `non_diegetic_music`. Free natural-language prose is reported to garble voices.
- Topic category: structure/format
- Example prompt fragment (verbatim field names from npaka's generated prompts): `integrated_multimodal_description: … [Shot 1] … [Shot 2] At 00:02.500, … overall_soundscape: … non_diegetic_music: …`
- Source URL: https://note.com/npaka/n/n0cbbbc57b488 (2026-08-08). Also https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide (JA ComfyUI docs, undated) and the arca.live "Ai 실사 채널" node post https://arca.live/b/aireal/179010691 (search snippet only; page not opened)
- Verbatim quote: arca.live snippet, "일반적인 자연어 서술의 프롬프트일 경우 깨지는 음성, 외계어등의 대화 음성에 문제가 생길 수 있고" (gloss: "with ordinary natural-language prompts, the dialogue audio can break or come out as alien-sounding speech"). The JA docs say 「H3 は 1 つのマルチモーダルプロンプトにショット、カメラ、台詞、SFX を載せます。」 (gloss: "H3 carries shots, camera, dialogue and SFX in one multimodal prompt").
- Model tag: H3-specific (full weights via ComfyUI)
- Evidence type: vendor statement (localized ComfyUI docs) + community anecdote (arca snippet). npaka ran T2V/I2V/R2V once each but did not report quality.

**R02**
- Technique: Write the idea in Japanese or Korean. Have an LLM with MiniMax's official `h3-prompt-writing` skill (or another AI prompt tool) expand it into the English H3 format. Then proofread the output by hand.
- Topic category: iteration workflow
- Example prompt fragment (verbatim Japanese instruction npaka gave Codex): 「猫耳メイドの女の子が踊るT2V用ダンスPVプロンプトを生成して」 (gloss: "generate a T2V dance-PV prompt of a cat-eared maid girl dancing")
- Source URL: https://note.com/npaka/n/n0cbbbc57b488. Also https://ascii.jp/elem/000/004/426/4426043/ (an LLM converted the Japanese idea 「日本で、夏の午後に部活帰りに坂道を下る学生が、呼び止められて、後ろを振り向き、また歩きはじめる」 into an English H3 prompt) and https://note.com/synth_brain/n/n2fa662b911c6 (AI-rewritten prompts checked by hand because the tool "sometimes makes mistakes")
- Verbatim quote: 「(1) Codexでスキル「h3-prompt-writing」をインストール。」 (gloss: "(1) Install the skill 'h3-prompt-writing' in Codex.")
- Model tag: H3-specific
- Evidence type: tested. npaka ran 3 clips, one per mode, on DGX Spark. 新清士/ASCII ran 1 idea in 2 styles on an RTX 4090. cue/synth_brain ran 9 clips. None compared against hand-written prompts.

**R03**
- Technique: When a tool auto-translates Korean scene text into English, keep the dialogue untranslated and watch for invented pronouns. Korean sentences often drop the subject, and machine translation can insert "I/we/you". The Korean-authored node neutralizes this, translates scene, appearance and voice fields, and passes `<d>` dialogue through verbatim.
- Topic category: other (localization)
- Example prompt fragment (illustrative): Korean scene field 「창가에 앉아 밖을 본다」 → English "A woman sits by the window and looks outside." (not "I sit…"); dialogue stays `<d>[Korean] …</d>`.
- Source URL: https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt (repo created 2026-10-28, last push 2026-11-10; announced on arca.live Ai 실사 채널)
- Verbatim quote (README, English): "Korean scene descriptions frequently omit the grammatical subject. If translation invents `I / we / you` even though the Korean source did not explicitly choose that perspective, the node neutralizes only that invented perspective."
- Model tag: H3-specific
- Evidence type: community anecdote. This is the node author's documented rule; the node is rule-based, and no tests are reported.

**R04**
- Technique: State the overall visual style once, at the very start of `[Shot 1]`. It then holds across later shots.
- Topic category: style & lighting
- Example prompt fragment (verbatim opening of npaka's T2V prompt): "2D-animated Japanese anime idol PV style."
- Source URL: https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt. Also https://note.com/npaka/n/n0cbbbc57b488
- Verbatim quote (README, English): "MiniMax H3 expects the overall visual style at the beginning of `[Shot 1]`."
- Model tag: H3-specific
- Evidence type: community anecdote (the node README restating the vendor guide) + tested (npaka's one T2V example)

**R05**
- Technique: Replace vague style words such as "CM風" (commercial-style) or a bare "cinematic"/"animation" with concrete filming grammar and balanced style tags. A vague style instruction produced surreal drift on H3. On Hailuo 2.3, one-word style tags skewed the look.
- Topic category: style & lighting
- Example prompt fragment (translated from myip's Korean examples): "low angle, over-the-shoulder, slow shutter, shallow depth of field"; hybrid tag "live-action-based character, animation texture, cel shading, cinematic lighting"
- Source URL: https://ascii.jp/elem/000/004/426/4426043/2/ (H3, 2026-08-10). Also https://myip.co.kr/board/read.php?id=3194&table=tip (Hailuo 2.3, 2026-12-05)
- Verbatim quote: ASCII, 「CM風にと指示して作成したものが次です。海の中に入り込むなど、冗談のような動画になっていますが、プロンプトを細かく指示していくと、かなり複雑な作り込みもできそうです。」 (gloss: "told only to make it commercial-style, it became a joke-like video that dives into the sea; more detailed instructions should allow complex work"). myip: 「'시네마틱'이라는 단어만 넣지 말고, 구체적 촬영 문법을 쓰는 거예요」 (gloss: "don't just put the word 'cinematic', use concrete filming grammar").
- Model tag: H3-specific (ASCII, local weights). Predecessor corroboration: Hailuo 2.3 (myip).
- Evidence type: community anecdote (1 clip on H3; unspecified number on Hailuo 2.3)

**R06**
- Technique (predecessor): Order the prompt as subject → action → camera → lighting → mood (myip), or who → where → what (elancer). Give the direction of movement, not just the verb.
- Topic category: structure/format
- Example prompt fragment (translated from myip's Korean example): "A female model slowly turns her head by the window, looks at the camera and smiles. The camera slowly orbits while pushing in. Natural light, soft shadows, cinematic color."
- Source URL: https://myip.co.kr/board/read.php?id=3194&table=tip (2026-12-05). Also https://www.elancer.co.kr/blog/detail/1054 (2026-03-04)
- Verbatim quote: myip, 「'주체 + 동작 + 카메라 + 조명 + 분위기' 순서로 잡으면 흔들림이 적습니다」 (gloss: "ordering it subject + action + camera + lighting + mood reduces wobble"). elancer: 「"왼쪽에서 오른쪽으로 이동하며 춤춘다"처럼 방향을 구체적으로 써야 합니다」 (gloss: "write the direction concretely, like 'dances while moving from left to right'").
- Model tag: predecessor (Hailuo 2.3 / 2.3-Fast)
- Evidence type: community anecdote. The myip author reports side-by-side comparisons without counts.

**R07**
- Technique (predecessor): Direct emotion through visible physical reactions, not emotion names. Start from a mildly emotional face rather than a blank one. Keep hands off the face.
- Topic category: motion & physics
- Example prompt fragment (translated from myip's Korean example): "tears well up but she holds them back and lightly bites her lip"; "hands stay out of frame" / "hands slowly near the chest"
- Source URL: https://myip.co.kr/board/read.php?id=3194&table=tip
- Verbatim quote: 「'슬프다'보다 '눈물이 차오르지만 꾹 참고, 입술을 살짝 깨문다'가 훨씬 자연스러웠어요」 (gloss: "'tears welling but held back, lip lightly bitten' was far more natural than 'sad'"). Also 「손이 얼굴에 닿는 동작은 실패 확률이 있으니, '손은 프레임 밖' 또는 '손은 천천히 가슴 근처'로 제한하면 안정적입니다」 (gloss: "hand-to-face actions can fail; limiting to 'hands out of frame' or 'hands slowly near the chest' is stable").
- Model tag: predecessor (Hailuo 2.3)
- Evidence type: community anecdote

**R08**
- Technique (predecessor): A 2024 Japanese user found that Chinese-translated prompts were followed more closely than Japanese ones. A 2026 Korean user found English more reliable for consistency instructions. (For H3, see R13: English direction with native-language lines.)
- Topic category: other (prompt language)
- Example prompt fragment: n/a (language choice)
- Source URL: https://note.com/ma_hack_online/n/ned109f88d227 (2024-10-11, early Hailuo AI / 海螺). Also https://www.elancer.co.kr/blog/detail/1054
- Verbatim quote: 「プロンプトを中国に翻訳して入力した方が反映度は高くなるように思います」 (gloss: "translating the prompt into Chinese seems to raise how much is reflected"; 中国 is the source's typo for 中国語). elancer: 「하이루오는 영어 프롬프트에서 더 안정적인 결과를 내는 경우가 많기 때문에, 인물 일관성과 관련된 지시어는 영어로 작성하는 것을 권장합니다」 (gloss: "Hailuo often gives more stable results with English prompts, so write consistency directives in English").
- Model tag: predecessor (early Hailuo AI 2024; Hailuo 2.3-Fast 2026)
- Evidence type: community anecdote

### Inferences
- Japanese testers converged on "native-language idea → LLM with the official skill → English structured prompt → human proofread". The structure looks like the practical fix for garbled speech, not just style.
- The predecessor ordering tips (R06) do not conflict with H3's format. They fit inside the `integrated_multimodal_description` text of each shot.

### Gaps
- No Korean or Japanese source A/B-tested structured versus free-prose prompts on the same seed. The "free prose garbles voices" claim rests on a search snippet from an unopened arca.live post.
- The full text of the arca.live posts (node announcements, the "All In One" workflow, "소소 팁") could not be read because of Cloudflare.

---

## How do they handle Korean or Japanese dialogue in the prompt?

### Takeaway
The consensus from Japanese testing:
- Write everything except the line in English.
- Give each speaker an ID and an English voice description.
- Put the exact line in its own language, either inside `<d>[Japanese] …</d>` or after "says in Japanese:".
- If the line is not scripted, the model speaks gibberish.

Pronunciation of hard, rare or loan words remains the main defect. Creators work around it by rewording, writing katakana, adding commas for pauses, and post-fixing intonation. On hosted H3 Turbo (Mage.space), Japanese was judged unusable.

No source reports burned-in subtitles actually appearing. Users still add "No subtitles…" sentences, which conflicts with ComfyUI's no-negatives guidance.

### Cited Findings

**R09**
- Technique: Script every spoken line explicitly with a speaker ID, a language tag and the exact words. An unscripted character speaks an unintelligible "mystery language".
- Topic category: dialogue & audio
- Example prompt fragment (verbatim from taka_friday549's own test prompt): "She stops, looks up at the sky, and speaks naturally in a calm, gentle voice. The young Japanese woman (S1) says:" then `<d>[Japanese] こんばんは。雨が上がりましたね。</d>`. taka adapted this from the official guide's English example, "The young woman with a quiet, breathy voice (S1) says: <d>[English] I get off at the next station.</d>", which his article quotes. He swapped `[English]` for `[Japanese]` and kept the line short (5 s clip).
- Source URL: https://note.com/taka_friday549/n/n7585ac978023 (2026-08-17). Also https://ascii.jp/elem/000/004/426/4426043/2/ and https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/. Korean summary of the same tag set (`(S1)`, `<d>[Language] …</d>`): https://discuss.pytorch.kr/t/minimax-33b-h3/11523
- Verbatim quote: ASCII caption, 「駅にいる少女の動画。セリフを指定していなかったので謎言語を話している」 (gloss: "girl at a station; no line was specified, so she speaks a mystery language"). taka on the earlier run: 「何を言っているのか分からない」 (gloss: "can't tell what is being said"). That was fixed by adding (S1), [Japanese] and the line.
- Model tag: H3-specific (local weights; taka at 864×480, 20 steps)
- Evidence type: tested. taka ran 1 clip before and 1 after. ASCII ran 1 clip. "Fixed" means the audio spoke the scripted line; it does not confirm lip sync. taka says the 864×480 picture was too rough to judge mouth movement.

**R10**
- Technique: Untagged alternative. Write the English lead-in "The character says in Japanese:" or "she speaks naturally in Japanese:" and put the line in 「」 on its own line. This also produced intelligible Japanese. Choose this or the `<d>` tags in R09; both are reported working.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, iPentec): "As she offers the popsicle, she speaks naturally in Japanese:" followed by 「アイスキャンディ。食べる？」
- Source URL: https://blog.takuya-andou.com/entry/minimax-h3 (2026-08-05). Also https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync (2026-08-04) and https://note.com/stray_dog0012/n/nd9d15a5393e3 (lines in 「」)
- Verbatim quote (takuya-andou, English in source): "The character says in Japanese:"
- Model tag: H3-specific (takuya: Phosphene/MLX port on Apple Silicon; iPentec: ComfyUI R2V)
- Evidence type: tested. takuya-andou had an LLM agent generate 152 clips overnight. iPentec made 3 clips.
- Conflict: the ComfyUI JA docs prescribe `<d>` tags with no quotation marks around spoken lines. These creators used 「」 or plain text after a colon.

**R11**
- Technique: Keep scene, action, camera and voice description in English. Only the spoken words stay in Japanese or Korean. Treat prompt language and dialogue language as separate controls.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, notenki-lab): "A young adult Japanese woman (S1) looks at the camera and speaks in a bright, friendly voice." then `(S1) <d>[Japanese] おかえり。ずっと待ってたよ。</d>`
- Source URL: https://studiodive.info/archives/8668 (2026-10-18). Also https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/ (2026-11-01), https://note.com/taka_friday549/n/n7585ac978023, https://blog.takuya-andou.com/entry/minimax-h3 and the Korean node README (dialogue never translated)
- Verbatim quote (studiodive): 「プロンプトの言語とセリフの言語を分けて考える、という発想自体が参考になる」 (gloss: "the idea of treating the prompt's language and the dialogue's language separately is itself useful")
- Model tag: H3-specific
- Evidence type: community anecdote, backed by several testers' working prompts
- Conflict (predecessor): on Hailuo 2.3, a Korean creator found the opposite split more stable, with core action in Korean and only camera terms in English: 「핵심 동작은 한국어로 명확히 쓰고, 카메라 용어 정도만 영어를 쓰는 편이 안정적이었습니다」 (https://myip.co.kr/board/read.php?id=3194&table=tip).

**R12**
- Technique: Add explicit fidelity sentences. The line is spoken exactly as written and not translated or paraphrased, and the lips must match the line.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, abechin): "The narration must be spoken exactly in Japanese as written above. Do not translate or paraphrase the dialogue." (verbatim, iPentec) "Her lip movements must accurately match the Japanese dialogue."
- Source URL: https://note.com/abechin_t/n/n178da748f898 (2026-09-13). Also https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync
- Verbatim quote: as in the example fragment (English in source)
- Model tag: H3-specific (abechin: Turbo LoRA builds; iPentec: R2V)
- Evidence type: tested (abechin: 24+ runs; iPentec: 3 clips). The sentences sat in every prompt, so their own effect was never isolated with an A/B test.

**R13**
- Technique: Make Japanese lines easy to pronounce:
  - Write loanwords and proper nouns in katakana.
  - Replace acronyms like "AI" (broken even as 「エーアイ」) with a paraphrase.
  - Avoid tongue-twister repetitions, and read the line aloud before generating.
  - When a short or unusual word is misread, rewrite the sentence rather than forcing it.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim lines from sources): ariavisuals `<d>[Japanese] はじめまして。私、この世界にいないんです。</d>`; takuya-andou's short CM line 「今夜の夢を、録音しよう」
- Source URL: https://note.com/ariavisuals/n/n84bb96d79bfe (2026-08-06; partly paywalled). Also https://blog.takuya-andou.com/entry/minimax-h3
- Verbatim quote (ariavisuals): 「「AI」と書いたら発音が崩れました（実測）。「エーアイ」でもまだ不安定。」 (gloss: "writing 'AI' broke the pronunciation (measured); even 'エーアイ' was still unstable"). Also 「どうしても言わせたい固有名詞は、カタカナ化+読点で区切って余裕を与える」 (gloss: "for a proper noun you must keep, write it in katakana and set it off with commas to give it room").
- Model tag: H3-specific (ariavisuals: ComfyUI, RTX 4090)
- Evidence type: tested. ariavisuals' sample size is not stated in the free part. takuya-andou reports many clips without per-word counts.

**R14**
- Technique: Control pauses with punctuation. A comma (読点) inserts a beat, and long lines are more stable when split with commas. 「……」 and 「。」 also produced pauses, measured at 0.3–0.7 s silences at each break in 8 of 8 clips.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim line): 「……あ、来てくれたんだ。今日もいっしょにやろっか」
- Source URL: https://note.com/stray_dog0012/n/nd9d15a5393e3 (2026-11-20). Also https://note.com/ariavisuals/n/n84bb96d79bfe
- Verbatim quote (stray_dog): 「台詞の区切りの位置に0.3〜0.7秒の無音が入っていました。今回作った8本すべてで同じです。」 (gloss: "0.3–0.7 s of silence at line breaks, the same in all 8 clips"). ariavisuals: 「長文は読点で区切るほど安定」 (gloss: "long lines get more stable the more you split them with commas").
- Model tag: H3-specific (local, 16 GB VRAM, 832×480)
- Evidence type: tested (stray_dog, 8 clips, measured)
- Conflict: the ComfyUI JA docs say 「省略号は避ける」 ("avoid ellipses") and "one end mark per line". stray_dog used 「……」 successfully.

**R15**
- Technique: Describe the voice in English, outside the dialogue tag, at the speaker's first appearance: age, gender, timbre, pitch and pace. Change the descriptor itself, not a synonym. "mature woman" and "middle-aged woman" gave the same voice.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, ariavisuals): "calm, composed, gentle voice, slightly lower in pitch, speaking at a relaxed unhurried pace"; "bright, warm, clear and friendly voice"
- Source URL: https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/ (2026-11-01). Also https://note.com/ariavisuals/n/n84bb96d79bfe
- Verbatim quote (notenki-lab): 「今回の検証では「mature woman」と「middle-aged woman」で同じ結果になったんだよな。」 (gloss: "in this test 'mature woman' and 'middle-aged woman' gave the same result")
- Model tag: H3-specific
- Evidence type: tested (notenki-lab: a handful of clips on one line; ariavisuals: one comparison pair)

**R16**
- Technique: Give delivery and emotion as an adverbial voice phrase, and delete any leftover descriptor that contradicts it. Also make the line's wording fit the emotion, because a gentle line resisted "angry".
- Topic category: dialogue & audio
- Example prompt fragment (verbatim): "whispering slowly in an eerie, unsettling tone" (worked); "speaking softly with a warm, gentle smile" (worked); "speaking in an angry, frustrated tone" (weak)
- Source URL: https://notenki-lab.com/posts/025_minimax-h3-voice-prompts/
- Verbatim quote: 「まあ、「おかえり。ずっと待ってたよ。」って台詞だからな。」 (gloss: "well, the line is 'welcome home, I've been waiting'", explaining why anger fell flat). The failure cause was a leftover "speaks in a bright, friendly voice." (verbatim) contradicting the new emotion.
- Model tag: H3-specific
- Evidence type: tested (notenki-lab, 3 emotions × 1 line)

**R17**
- Technique: For narration without mouth movement, write that the line is said in an off-screen voiceover and that the lips stay closed.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, ariavisuals): "says in an off-screen voiceover" + "while her lips remain completely closed"
- Source URL: https://note.com/ariavisuals/n/n84bb96d79bfe. Also https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote (JA docs): 「ボイスオーバー: `says in an off-screen voiceover` と唇が閉じたまま」 (gloss: "voice-over: `says in an off-screen voiceover` with the lips closed")
- Model tag: H3-specific
- Evidence type: vendor statement (ComfyUI docs) + community anecdote (ariavisuals). No test count given.

**R18**
- Technique: Keep the audio lane clean for dialogue. Turn off score with "No background music." or `non_diegetic_music: N/A`. Have H3 produce voice and ambience only, and layer impact SFX from separate material, because H3's own impact sounds were dull.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, iPentec): "Audio: a clear, soft young female Japanese voice, gentle and friendly delivery. Light summer ambience with a faint breeze and distant cicadas. No background music."
- Source URL: https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync. Also https://note.com/stray_dog0012/n/nd9d15a5393e3 and https://note.com/taka_friday549/n/n7585ac978023 (BGM `N/A`)
- Verbatim quote (stray_dog): 「物がぶつかる音などは鈍くて、使いにくい音でした。H3には声だけを作らせて、足音やドアの音などの効果音は、素材をあとから重ねたほうがきれいに仕上がります」 (gloss: "impact sounds were dull and hard to use; have H3 make only the voice and layer footsteps, doors and other SFX afterwards")
- Model tag: H3-specific
- Evidence type: tested (stray_dog, 8 clips; iPentec, 3 clips)

**R19**
- Technique: Lock a character's voice across lines with an audio reference. Extract the audio of a good first clip and pass it as a reference ("speak in this person's voice"), then write the new line as dialogue. Do not copy the reference's words. Without a sample, changing only the seed changed the speaker.
- Topic category: subject & reference binding
- Example prompt fragment (verbatim, JA docs): "answering in the voice referenced from <Audio 1>" (name the audio in the same sentence; mark it `reference` in R2V retention)
- Source URL: https://note.com/stray_dog0012/n/nd9d15a5393e3. Also https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide, https://brunch.co.kr/@ainote/97 (KO: register a voice sample so the voice carries across lines) and arca.live https://arca.live/b/aireal/179367075 (search snippet only: audio is a voice reference, and actual lines go in the timeline)
- Verbatim quote (stray_dog): 「最初の動画から音声だけを抜き出して、「この人の声で喋って」と渡しました。」 (gloss: "I extracted just the audio from the first video and passed it with 'speak in this person's voice'"). Also 「シード（乱数）だけ変えて3本作りました。声の高さを測ると、291Hz・314Hz・340Hzと、1本ずつ違います。聞いても別の人の声です。」 (gloss: "changing only the seed gave 291/314/340 Hz, each a different person's voice").
- Model tag: H3-specific (local, 16 GB VRAM)
- Evidence type: tested (stray_dog: Line B matched on the 1st try, Line A needed 3 tries; matches judged by ear, not by pitch numbers)

**R20**
- Technique: To keep a supplied speech recording exactly, as in an R2V lip-sync take, connect it as reference audio. Open the prompt by declaring the audio is reused as is, and bind the image as the exact first frame.
- Topic category: dialogue & audio
- Example prompt fragment (verbatim, iPentec): "<Audio 1> exactly as it is.," … "Use the provided image as the exact first-frame and character reference."
- Source URL: https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync (2026-08-04)
- Verbatim quote: "<Audio 1> exactly as it is.," (English in source; audio wired to the R2V node's `ref_audio_0`)
- Model tag: H3-specific (ComfyUI Reference-to-Video, Sol-Attn patcher)
- Evidence type: tested (3 clips varying only the attention patch). The page shows the videos but gives no written lip-sync evaluation.

**R21**
- Technique: With two or more speakers and audio references, lines can go to the wrong person. Anchor each line to a visible event, not a timecode. If misassignment persists, generate each speaker's audio separately and reference it with `fully_copy` / `partially_copy`.
- Topic category: dialogue & audio
- Example prompt fragment (illustrative): "As (S2) sets the cup down, (S2) replies: <d>[Japanese] …</d>"
- Source URL: https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: 「複数話者 + オーディオ参照: 誤割当あり; タイムコードより可視イベントに結び付け; 必要なら話者別に外部生成し、用途に合うマーカー（`fully_copy` か `partially_copy`）で参照する」 (gloss: "multi-speaker + audio refs: misassignment occurs; tie lines to visible events rather than timecodes; if needed generate per speaker externally and reference with the fitting marker")
- Model tag: H3-specific
- Evidence type: vendor statement (localized ComfyUI docs)

**R22**
- Technique: Assign speaker IDs per voice and keep them across shots:
  - Use `(S1,S2)` for simultaneous speech.
  - Silent characters get no ID.
  - When a different person acts or speaks, start a new event row, which in practice means a new beat.
- Topic category: dialogue & audio
- Example prompt fragment (illustrative): "(S1) says: <d>[Korean] …</d> … (S2) answers: <d>[Korean] …</d>"
- Source URL: https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide. Also https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt
- Verbatim quote (JA docs): 「ID は話者単位で振り、同じ話者はショットをまたいでも同じ ID を使う; 同時に話す・歌う `(S1,S2)`; 発声しないキャラには ID を付けない」 (gloss: "IDs per speaker, same ID across shots; simultaneous speech/singing `(S1,S2)`; no ID for non-vocal characters"). README: "Each visible timeline row is one real event with one target person/group."
- Model tag: H3-specific
- Evidence type: vendor statement (ComfyUI docs) + community anecdote (node README rule)

**R23**
- Technique: Mark a line that continues across a cut with `<scenetrans>`. Mark a line cut off by the clip's end with `<cutoff>`. The Korean node instead refuses lines that clearly cannot fit before the next shot or the end.
- Topic category: multi-shot & pacing
- Example prompt fragment (illustrative): "(S1) says: <d>[Japanese] 明日も、ここで<cutoff></d>"
- Source URL: https://discuss.pytorch.kr/t/minimax-33b-h3/11523 (KO summary of the vendor guide). Also https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide and https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt
- Verbatim quote (PyTorchKR): 「같은 대사가 컷을 넘어 이어지면 양쪽 지점에 `<scenetrans>`를, 영상이 끝나면서 말이 잘리면 `<cutoff>`를 씁니다.」 (gloss: "if the same line continues across a cut, put `<scenetrans>` at both points; if speech is cut off as the video ends, use `<cutoff>`"). JA docs: 「動画の終端でセリフが途切れる場合、途切れた位置に `<cutoff>` を置く」 (gloss: "when a line is cut off at the end of the video, put `<cutoff>` where it breaks").
- Model tag: H3-specific
- Evidence type: vendor statement (relayed)

**R24**
- Technique: Write on-screen text (signs, labels) as a quoted string in its original language inside the English description. Spoken lines go in `<d>` without quotes.
- Topic category: other (on-screen text)
- Example prompt fragment (verbatim, JA docs): `A red neon sign reading "营业中"`
- Source URL: https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide. Also https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt (double-quoted screen text is preserved untranslated)
- Verbatim quote: 「画面文字: 各文字列を英語の二重引用符で囲み、原文のまま記述する」 (gloss: "on-screen text: wrap each string in English double quotes and keep the original wording"). The Korean summary says the same, and names subtitles among the text that is actually visible: 「화면에 실제로 보이는 간판이나 자막, 라벨 같은 텍스트는 영어 큰따옴표로 감싸고 원문 그대로 보존합니다」 (https://discuss.pytorch.kr/t/minimax-33b-h3/11523).
- Model tag: H3-specific
- Evidence type: vendor statement

**R25**
- Technique: On hosted H3 Turbo (Mage.space), Japanese dialogue was judged unusable as entered. The partial workaround was to translate the prompt into English, hand-type the Japanese line in romaji, and add a "日本語で" ("in Japanese") instruction. That improved results but still left unnatural pronunciation. The reviewer's split was H3 Turbo for character consistency and LTX for voice.
- Topic category: negatives & failure avoidance
- Example prompt fragment (illustrative): "She says in Japanese (日本語で): 'Konnichiwa, mata aeta ne.'"
- Source URL: https://studiodive.info/archives/8668 (2026-10-18; reports another creator's test)
- Verbatim quote: 「プロンプトとセリフを英語に翻訳し、日本語のセリフだけをローマ字で手入力し、「日本語で」という指示を加える工夫を試した。この工夫によって、だいぶ結果は良くなった」 (gloss: "translated prompt and lines into English, typed only the Japanese line in romaji and added 'in Japanese'; results improved considerably"). Also 「発音やイントネーションが不自然になる部分が、最後までずっと残った」 (gloss: "unnatural pronunciation and intonation remained to the end").
- Model tag: H3-specific (hosted H3 Turbo on Mage.space)
- Evidence type: community anecdote (second-hand write-up of one creator's tests)

### Inferences
- `<d>[Japanese]` tags and "says in Japanese:" + 「」 both work on local weights, so the critical part is scripting the exact words and naming the language. The tag syntax mainly adds speaker-binding and cut-handling control (R22, R23).
- Pronunciation errors cluster on rare, formal and loan words, and they vary with the variant (quantization, Turbo LoRA, sampler; see R37–R38). Rewording the line is the cheapest fix.
- The romaji workaround (R25) was reported only for a hosted Turbo variant. Local-weight testers writing kana/kanji in `<d>` did not need it.

### Gaps
- No Korean or Japanese source gives a written verdict on lip-sync quality:
  - iPentec only embeds its videos.
  - ASCII does not discuss lip sync.
  - taka_friday549 found the picture too rough to judge.
  - brunch claims natural lip sync for one example without a test.
  The record supports "the audio speaks the scripted line", not "mouths match".
- No tested Korean-language report of H3 speaking Korean lines (lip sync, pronunciation) was found or opened. Korean sources only restate that Korean is one of the 11 languages.
- An arca.live search snippet suggested that a Japanese-language setting turned Korean lines into Japanese. The snippet had no quoted text or tied URL, so it is unverified.
- No source documents burned-in subtitles or captions actually appearing on H3 output, or a tested fix. taka_friday549 included "No subtitles, captions, logos, or on-screen text." and checked for on-screen text but reported none.
- The ariavisuals recipe is partly paywalled: settings and failure stories were not read. The stray_dog full prompt is members-only.

---

## Camera, motion, multi-shot, character consistency, voice reference and image reference tips

### Takeaway
For H3, write camera moves inside the shot's action sentence, as type + optional amplitude/speed from the published motion table. Mark cuts with `[Shot N] At 00:0x.xxx`, and cut only when new information enters.

Japanese long-form makers chain ≤15 s clips that share the same reference images and sheet. Prompt-only chaining drifts. Bind references by number and role, as in "<Subject 1> is … in <Picture 1>".

Predecessor-era bracket camera commands and term lists conflict with H3's sentence-form rule.

### Cited Findings

**R26**
- Technique: Write camera motion as part of the shot's action sentence, as the move type plus optional amplitude (`with small/large amplitude`) and speed (`at slow/fast speed`). Do not append it as a trailing label. Use only the published move names; "Dynamic" is not one, so use Tracking Shot.
- Topic category: camera
- Example prompt fragment (verbatim, JA docs): "[Shot 1] ... The camera pushes in with small amplitude at slow speed toward the letter in her hands." and "[Shot 2] At 00:03.500, the camera pans right with large amplitude at fast speed, revealing the open doorway."
- Source URL: https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide. Also https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt
- Verbatim quote (JA docs): 「動きは動作文に書き込みます。文末にラベルとして並べないでください。」 (gloss: "write movement into the action sentence; do not list it as labels at the end"). README: "`Dynamic` is not a selectable H3 camera-motion option; use `Tracking Shot`…"
- Model tag: H3-specific
- Evidence type: vendor statement (ComfyUI docs) + community anecdote (node README)
- Predecessor corroboration: on Hailuo 2.3, sentence form 「'카메라가 천천히 돌면서 푸시인'처럼 문장형으로 쓰는」 was more predictable than 「'dolly, push in, rotate' 나열」 ("listing 'dolly, push in, rotate'") (https://myip.co.kr/board/read.php?id=3194&table=tip).

**R27**
- Technique (predecessor): On the Director models, bracketed camera commands go at the start of the prompt. Repeat a command to emphasize it. Combine moves for reveals or orbits. This conflicts with H3's rule (R26).
- Topic category: camera
- Example prompt fragment (verbatim): `[Push in] A professional portrait of a Japanese business person in a modern office environment`; `[Truck right,Pan left,Tracking shot]`
- Source URL: https://note.com/th1980/n/na526e4b085ae (2025-06-24)
- Verbatim quote: 「基本構文：[コマンド1,コマンド2,コマンド3]」 (gloss: "basic syntax: [command1,command2,command3]"). Also 「同じコマンドを繰り返すことで、その動きを強調することができます：[Push in,Push in]」 (gloss: "repeating a command emphasizes the move").
- Model tag: predecessor (Hailuo I2V-01-Director / T2V-01-Director)
- Evidence type: community anecdote (how-to without test data)

**R28**
- Technique (predecessor): Give each camera move its motivation in one sentence. Start from a single camera preset and refine with text. If the subject smears, shorten the prompt. If the frame is static, add exactly one more preset. Do not stack unprioritized moves.
- Topic category: camera
- Example prompt fragment (translated from myip's Korean example): "Because the person crosses the plaza, the camera cranes up to reveal the street and at the same time tilts down to catch the expression."
- Source URL: https://myip.co.kr/board/read.php?id=3194&table=tip
- Verbatim quote: 「카메라 무빙을 쓸 때 저는 '동작의 동기'를 한 문장으로 적습니다. 왜 카메라가 움직이는지 넣으면 더 자연스러워지거든요.」 (gloss: "I write the motive of the move in one sentence; stating why the camera moves makes it more natural"). Failure context: 「카메라 무빙을 지시하면 오히려 화면이 뭉개지는 경우가 많았거든요」 (gloss: "directing camera moves often smeared the picture" on earlier tools).
- Model tag: predecessor (Hailuo 2.3)
- Evidence type: community anecdote

**R29**
- Technique: Multi-shot in one clip:
  - `[Shot 1]` has no timestamp.
  - Each later shot opens with a single, strictly increasing cut instant (`[Shot 2] At 00:03.500, …`), not a range.
  - Cut only when subject, space, state, viewpoint or time brings new information; otherwise keep one shot and move the camera.
  - Treat the times as approximate targets.
- Topic category: multi-shot & pacing
- Example prompt fragment (verbatim, JA docs): `[Shot 2] At 00:03.500, the camera cuts to...` (npaka's T2V used five timed shots at 00:00 / 00:02.500 / 00:05.000 / 00:08.000 / 00:10.000)
- Source URL: https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide. Also https://note.com/npaka/n/n0cbbbc57b488 and https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt (emits "At approximately 2.00 seconds"; 0.5 s grid)
- Verbatim quote (JA docs): 「カットは被写体・空間・状態・視点・時間について新しい情報を導入します。…距離やわずかな角度だけが変わるときは 1 ショットのままカメラを動かします。」 (gloss: "a cut introduces new information about subject, space, state, viewpoint or time; when only distance or a slight angle changes, keep one shot and move the camera")
- Model tag: H3-specific
- Evidence type: vendor statement (ComfyUI docs) + community anecdote (node README) + tested (npaka, 1 clip)
- Conflict: Korean-language H3 gallery prompts use range labels such as 「0~7초:」「7~15초:」 (https://minimaxh3.co.kr/video-prompts — unofficial gallery of translated X posts, not Korean-authored tests) and "0-4s" (https://carat.im/prompt-gallery/minimax-h3). The predecessor tip splits a 6 s clip 「2초는 설정, 2초는 감정 변화, 2초는 여운」 ("2 s setup, 2 s emotional change, 2 s afterglow") (myip, Hailuo 2.3).

**R30**
- Technique: Bind each reference by number and role in a full sentence. Name the subject, say which picture it comes from, and list what to preserve. A reference sheet gets its own `<Picture N>`, and its panels are described and named.
- Topic category: subject & reference binding
- Example prompt fragment (verbatim, npaka R2V): "<Subject 1> is the girl character in <Picture 1>, preserving her face, hairstyle, outfit, body proportions, color palette, and overall character design from the reference image."
- Source URL: https://note.com/npaka/n/n0cbbbc57b488. Also https://carat.im/prompt-gallery/minimax-h3 (KO: refer to Image 1 / Video 2 and give each a role such as character, background, camera move or voice), https://kitpa.org/news/1795 (KO: 「사진 1」「사진 2」 by number) and https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote: as in the example fragment (English in source). ASCII p2 reports that 1-image and 4-image Omni Reference runs kept faces, outfits and backgrounds consistent.
- Model tag: H3-specific (R2V / Omni Reference)
- Evidence type: tested (npaka, 1 R2V clip; 新清士/ASCII, several clips)

**R31**
- Technique: In image-to-video, open with the first-frame alignment line. Then avoid text that contradicts the image's clothing or appearance, because contradictions reduce consistency.
- Topic category: image/first-frame
- Example prompt fragment (verbatim, npaka I2V): "For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced."
- Source URL: https://note.com/npaka/n/n0cbbbc57b488. Also https://www.ipentec.com/document/ai-image/video-generation-minimax-h3-lip-sync and https://github.com/Yamoon-jjang/comfyui-Ultra-MiniMax-H3-Prompt
- Verbatim quote (README): "For I2V/first-last-frame workflows, the reference image still constrains the visible character. Strongly contradictory clothing/appearance text can therefore reduce consistency"
- Model tag: H3-specific (I2VA / FL2VA)
- Evidence type: tested (npaka, 1 clip) + community anecdote (node README)

**R32**
- Technique: For videos longer than 15 s:
  - Split the script into ~10 s blocks, one H3 clip each.
  - Give every clip the same reference images and character sheet (Ref2V). Prompt-only chaining drifts.
  - Add a motion-reference video for choreography.
  - Keep total reference video + audio ≤15 s.
  - Generate clip by clip and approve each before the next.
- Topic category: multi-shot & pacing
- Example prompt fragment: n/a (workflow; the H3-Extender node with `run_mode: clip_by_clip`, `context_length` ≈22)
- Source URL: https://note.com/synth_brain/n/n2fa662b911c6 (2026-09-12). Also https://brunch.co.kr/@ainote/97 (KO: a 60 s contest piece as three or four 15 s clips with one character image) and https://blog.takuya-andou.com/entry/minimax-h3 (15 s from three 5 s cuts)
- Verbatim quote (synth_brain): 「プロンプトだけで32秒生成すると、クリップごとにダイバーの顔や装備がブレて別人になってしまう。」 (gloss: "generating 32 s from prompts alone, the diver's face and gear wobbled per clip and became someone else"). Also 「参照できる動画や音声の『合計の長さ』は最大15秒まで。」 (gloss: "the total length of referenced video and audio is at most 15 s").
- Model tag: H3-specific (community H3-Extender node, TurboLoRA 8 steps)
- Evidence type: tested (cue/synth_brain: a 90 s anime of 9 × 10 s clips, a 32 s prompt-only test and a 20 s BGM test)

**R33**
- Technique (predecessor): To keep a character consistent:
  - Repeat English consistency phrases.
  - Pin the framing with long-take wording.
  - Generate scene by scene, joining via start/end frames.
  - Describe gradual change instead of portal, vortex or distortion transitions.
- Topic category: subject & reference binding
- Example prompt fragment (verbatim English phrases from elancer): "same woman", "consistent face", "same character", "same hairstyle"; "continuous single take, no cuts"
- Source URL: https://www.elancer.co.kr/blog/detail/1054 (2026-03-04)
- Verbatim quote: 「"continuous single take, no cuts"를 함께 입력하면 컷 전환 가능성을 줄일 수 있습니다」 (gloss: "adding 'continuous single take, no cuts' lowers the chance of a cut"). Also 「한 번에 긴 영상을 생성하기보다 장면별로 생성한 뒤 연결하는 방식이 더 안정적입니다」 (gloss: "generating scene by scene and joining is more stable than one long generation").
- Model tag: predecessor (Hailuo 2.3-Fast)
- Evidence type: community anecdote

### Inferences
- H3's sentence-form camera rule (R26) and the Korean Hailuo 2.3 sentence-form finding (R28 context) agree. Bracket commands (R27) belong to the 01-Director models and should not be carried into H3 prompts.
- Range-labelled timelines (R29 conflict) are common in shared prompts but not in the vendor format. No source compared the two.
- Japanese long-form makers treat the 15 s cap and the ≤15 s total reference length as hard limits. Consistency comes from re-sending the same references, not from prompt wording.

### Gaps
- No Korean or Japanese source tested camera amplitude/speed wording against outcomes on H3.
- No source measured how well H3 holds a character across `[Shot N]` cuts inside a single clip, as opposed to across clips.

---

## Reported failure modes and fixes

### Takeaway
The recurring H3 failures are:
- gibberish speech when lines are not scripted
- misread Japanese words, especially rare, formal or loan words, which get worse with some Turbo LoRA / sampler / encoder combinations
- voice drift between seeds
- unwanted gibberish text on objects
- count and orientation errors
- character drift across chained clips

Fixes are scripting, rewording, voice references, generating 2–3 takes and picking by ear, choosing samplers or encoders, and a TTS-guided re-denoise for intonation. Users still write negative "no text/subtitles" sentences, although ComfyUI's docs say negatives do nothing at cfg 1. Creators disagree on whether to test small and scale up, since resolution changes the result even on the same seed.

### Cited Findings

**R34**
- Technique: Prompt-level bans ("no subtitles", "no garbled text", face-drift or hand-distortion bans) are common in Japanese and Korean shared prompts. ComfyUI's JA docs say not to use negatives with H3's cfg-1 guider and to describe what should appear instead. A Japanese overnight run still got gibberish text on products despite repeated no-text instructions.
- Topic category: negatives & failure avoidance
- Example prompt fragment (verbatim, taka_friday549): "No subtitles, captions, logos, or on-screen text."
- Source URL: https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide. Also https://note.com/taka_friday549/n/n7585ac978023, https://blog.takuya-andou.com/entry/minimax-h3, https://minimaxh3.co.kr/video-prompts (gallery bans 「얼굴 드리프트」「손 왜곡」「읽을 수 없는 글자」, "face drift / hand distortion / unreadable letters") and https://www.elancer.co.kr/blog/detail/1054 (predecessor: "no distorted faces", "no blurry motion", "no text overlays")
- Verbatim quote (JA docs): 「ネガティブは使わない: `BasicGuider` は `cfg` 1 で動作し、ネガティブ分岐はない。禁止リストは不要な概念を追加してしまう。表示すべき内容を記述する」 (gloss: "don't use negatives: BasicGuider runs at cfg 1 with no negative branch; a ban list adds unwanted concepts; describe what should be shown"). takuya-andou on stray text: 「文字を書きたい年頃なのかもしれません。」 (gloss: "maybe it's at the age where it wants to write letters").
- Model tag: H3-specific (local ComfyUI weights). Predecessor (Hailuo 2.3) for elancer.
- Evidence type: vendor statement (ComfyUI docs) against community anecdote (users' ban sentences). takuya-andou's 152-clip run is the only sizable sample, and in it the in-prompt bans did not stop stray text.
- Conflict: stated, not resolved. The docs say negatives add concepts, while users keep writing "No subtitles…". No source tested either.

**R35**
- Technique: Fix bad Japanese intonation without changing H3's voice:
  1. Generate the line correctly with a separate TTS (Irodori TTS).
  2. Encode it into H3's audio latent next to the normal video latent.
  3. Add fresh noise to both and re-denoise from a mid sigma of about 0.73–0.80.
  The reading comes from the TTS, and the timbre returns to H3's.
- Topic category: iteration workflow
- Example prompt fragment: n/a (sampling workflow; lcm sampler, Pika H3 Flex 6 steps then 3 re-denoise steps, SigmaShift video 12 / audio 3)
- Source URL: https://note.com/highdrama/n/nca7d60ac5f8b (2026-11-30)
- Verbatim quote: 「始まりのsigmaは0.73前後。0.80でも直る。0.85だと語によって元の変なイントネーションに戻り、0.92以上はほぼ元の読みに戻る」 (gloss: "start sigma around 0.73; 0.80 also fixes it; at 0.85 some words revert to the odd intonation; ≥0.92 nearly reverts"). Also 「ノイズを足さずに途中のsigmaから続けると、絵が崩れる」 (gloss: "continuing from a mid sigma without adding noise breaks the picture").
- Model tag: H3-specific (RTX 5090, 480×864, 8 s; 6-step sigma schedule with Pika H3 Flex). The author suspects his quantized model or a low-step LoRA causes the misreadings in the first place: 「自分の使っているモデルの量子化とか低ステップLoRAの影響かもしれませんが」.
- Evidence type: tested (鈴木憂一/highdrama, 3 problem words 「舞踏会」「華麗」「お行儀」, judged by ear; no written fix shown for 「お行儀」)

**R36**
- Technique: On Turbo-LoRA builds, choose sampler, scheduler and text encoder for line accuracy as well as picture quality. In one test the nvfp4 Qwen3-VL encoder beat the Int8 ConvRot one for Japanese. The best combinations were the larryvrh 8-step LoRA with `sa_solver/simple`, and the lightx2v 8-step LoRA with `er_sde/simple`.
- Topic category: parameters (duration, resolution, frames)
- Example prompt fragment (verbatim Japanese line used): 「坊主が上手に屏風にボーズの絵を描いた」 (a tongue-twister, ×3)
- Source URL: https://note.com/abechin_t/n/n178da748f898 (2026-09-13)
- Verbatim quote: 「er_sde / beta は「坊主→ぼうじゅ」のような誤読があり△です。」 (gloss: "er_sde/beta had misreadings like 坊主→'bōju', rated △")
- Model tag: H3-specific (Turbo LoRAs: lightx2v 4/8-step, larryvrh v4 6/8-step; 1376×768, 10 s, RTX 5060 Ti 16 GB)
- Evidence type: tested (あべちん: 24 runs per encoder, fixed seed, 1 line)

**R37**
- Technique: Speed-ups trade away speech quality:
  - The Turbo LoRA is "experimental, quality may drop" (npaka).
  - EasyCache is reported to degrade audio depending on settings (npaka).
  - On arca.live, a reply held that H3 itself breaks audio at low step counts, and advised at least ~12 steps when no audio reference is used.
- Topic category: parameters (duration, resolution, frames)
- Example prompt fragment: n/a (sampler steps)
- Source URL: https://note.com/npaka/n/n0cbbbc57b488. Also arca.live https://arca.live/b/aiart/180916894 (「미맥 h3 음성 질문 있습니다」; search snippet only, page not opened)
- Verbatim quote (npaka): 「H3向けには4 stepで生成するTurbo LoRAも登場しています。ただし、現在はまだ試験的で、品質が低下する場合があります。」 (gloss: "a 4-step Turbo LoRA for H3 exists, but it is still experimental and quality may drop"). npaka also writes 「H3では設定によって音声品質が低下する報告もあります」 ("reports that audio quality drops depending on settings", re EasyCache).
- Model tag: H3-specific (Turbo LoRA / EasyCache variants; the arca asker used 4 steps, LoRA strength 1)
- Evidence type: community anecdote
- Conflict: あべちん (R36) got good Japanese with some 8-step LoRA combinations, and highdrama (R35) generated with a 6-step schedule. Those results do not fit a blanket "≥12 steps" rule. Yet highdrama himself suspects quantization or low-step LoRAs behind his misread words. Results look variant-specific, and none of these sources isolated steps as the only variable.

**R38**
- Technique: Expect take-to-take variance in speech. Generate 2–3 takes per line and pick by ear, then keep the chosen take's audio as the voice sample. Pitch numbers did not identify which takes matched.
- Topic category: iteration workflow
- Example prompt fragment: n/a
- Source URL: https://note.com/stray_dog0012/n/nd9d15a5393e3. Also https://note.com/highdrama/n/nca7d60ac5f8b
- Verbatim quote (highdrama): 「聞き比べるのに声の高さなどの数値も取ってみましたが、台詞の位置が少しずれるだけで比べられなくなるので、結局は耳で決めました。」 (gloss: "I measured pitch and other numbers, but a slight shift in line position made comparison impossible, so I decided by ear")
- Model tag: H3-specific
- Evidence type: tested (stray_dog, 8 clips; highdrama)

**R39**
- Technique: Test cheaply, but know that canvas size changes the result. Same seed + different size = different clip. stray_dog therefore tests small and renders finals at full size from the start, rather than upscaling a small "hit". The JA docs add that resizing changes the video latent but not the audio latent, so dialogue adherence can shift. A canvas above native 1344×768 only adds render time.
- Topic category: parameters (duration, resolution, frames)
- Example prompt fragment: n/a (length is a 24 fps frame count, default 124 ≈ 5 s, snapping to 17k+5 per the JA docs)
- Source URL: https://note.com/stray_dog0012/n/nd9d15a5393e3. Also https://docs.comfy.org/ja/tutorials/video/minimax/minimax-h3-prompt-guide
- Verbatim quote (stray_dog): 「サイズを変えると、シードが同じでも中身が変わります。小さいサイズで当たりを選んでも、大きいサイズでは選び直しになります。」 (gloss: "changing the size changes the content even with the same seed; a hit picked small must be re-picked large")
- Model tag: H3-specific (local weights)
- Evidence type: tested (stray_dog) + vendor statement (docs)
- Conflict: Korean sources recommend validating at low resolution and then re-rendering the chosen prompt at 2K/1080p:
  - H3: test on the free 768p local weights, then render on the paid 2K API (https://brunch.co.kr/@ainote/97).
  - Hailuo 2.3: 「768p로 프롬프트와 구도를 먼저 검증한 뒤, 마음에 드는 컷만 1080p로 재생성」 ("validate prompt and composition at 768p, then regenerate only the cuts you like at 1080p") (myip).
  - Hailuo 2.3-Fast: the same advice (elancer).
  That works for validating a prompt, not for keeping a specific take.

**R40**
- Technique: Keep each clip simple, with one clear subject. Expect these errors and check for them:
  - counts (asked 3, got 4)
  - ignored portrait orientation
  - product and character drift between cuts
  - lids not staying closed
  - mispronunciation
  About a quarter of an unattended 152-clip batch was rejected.
- Topic category: negatives & failure avoidance
- Example prompt fragment: n/a
- Source URL: https://blog.takuya-andou.com/entry/minimax-h3 (2026-08-05)
- Verbatim quote: 「縦動画を頼んだのに映像自体が横向きになる」 (gloss: "asked for a vertical video, but the picture itself came out sideways")
- Model tag: H3-specific (Phosphene MLX port on Apple Silicon, 5 s cuts)
- Evidence type: tested (takuya0411 with a Codex agent: 152 clips, ~40 rejected, 59 finished pieces)

### Inferences
- Speech defects depend on the variant: quantized or Turbo builds, sampler and encoder all change misreadings (R35–R37). A tip from one build should not be applied to the hosted 2K API without retesting.
- The most reliable fixes for Japanese lines are cheap text-side ones: script the words, simplify or reword, add commas, keep the voice descriptor consistent. Expensive fixes are TTS re-denoise and per-speaker external audio.
- The negative-prompt question (R34) is unresolved. The vendor-side docs say bans cannot work at cfg 1, and the only large anecdotal sample (takuya-andou) is consistent with that.

### Gaps
- No Korean source reports tested failure modes for H3 itself. Korean failure material comes from Hailuo 2.3 (myip, elancer) or from unopened arca.live threads.
- No source tested the hosted 2K API's Japanese or Korean speech against the open weights.
- Subtitle and caption burn-in on H3 is neither confirmed nor refuted by any Korean or Japanese source.
- YouTube tutorials (KO/JA), X posts, Zenn, Naver blog and 클리앙 were not reached, so creator video walkthroughs are absent from this set.
