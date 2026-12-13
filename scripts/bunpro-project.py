"""Fit a local E5/UMAP atlas. Freeze the initial positions for future imports."""
from bisect import insort
import hashlib
import json
import os
from pathlib import Path

import numpy as np
from scipy.cluster.hierarchy import cut_tree, linkage
import onnxruntime as ort
from tokenizers import Tokenizer

from english_senses import EnglishSenses

ROOT = Path(__file__).resolve().parents[1] / ".private"
MODEL = "Xenova/multilingual-e5-small@761b726dd34fb83930e26aab4e9ac3899aa1fa78"
LABELS = """
家族|Family|家人|parents, relatives, siblings, children, husbands and wives
人々|People|人物|people, pronouns, generations and personal identity
食べ物|Food|食物|food, meals, vegetables, meat, ingredients, dishes and eating
飲み物|Drinks|飲料|drinks, coffee, tea, juice and beverages
台所|Kitchen|廚房|kitchen utensils, tableware, cooking and preparing food
住まい|Home|居家|houses, rooms, furniture, household appliances and living spaces
衣服|Clothing|衣著|clothing, fashion, shoes, wearing clothes and accessories
色|Colors|色彩|colors, red, blue, green, shades and coloring
買い物|Shopping|購物|shops, prices, money, payments, buying and selling
学校|School|學校|education, students, classes, studying and school subjects
仕事|Work|工作|jobs, professions, office work, companies and business
社会|Society|社會|government, law, public life and institutions
言葉|Language|語言|languages, words, reading, writing and grammar
会話|Conversation|交談|speech, questions, answers, greetings and conversation
気持ち|Feelings|情緒|emotions, sadness, worry, love, happiness and moods
考え|Thought|思考|thought, memory, beliefs, knowledge and decisions
関係|Relationships|人際關係|friendship, affection and social relationships
音楽|Music|音樂|musical instruments, songs, voices, listening and performing music
芸術|Arts|藝術|art, books, film, photography and creative work
遊び|Leisure|休閒|hobbies, games, holidays and recreation
スポーツ|Sports|運動|exercise, athletics, sports, competitions and physical training
旅行|Travel|旅行|travel, trips, hotels, sightseeing and journeys
交通|Transport|交通|trains, stations, cars, buses, ships, roads and transport
方向|Direction|方位|left, right, north, south, direction, positions and locations
動き|Movement|動作|moving, walking, turning, entering, leaving, jumping and running
手仕事|Handling objects|手部動作|holding, taking, putting, pushing, cutting, bending and using objects
時間|Time|時間|time, earlier, later, clock hours, mornings and evenings
暦|Calendar|曆法|dates, days of the week, months, years and calendar periods
数|Numbers|數量|numbers, counters, counting, quantity, many, more and less
天気|Weather|天氣|weather, seasons, temperature, rain, sunshine and clouds
自然|Nature|自然|mountains, rivers, sea, sky, forests and natural landscapes
動物|Animals|動物|animals, fish, birds, insects and pets
植物|Plants|植物|plants, trees, flowers, seeds and growing
体|Body|身體|human body parts, limbs, face, eyes and physical features
健康|Health|健康|health, medicine, disease, hospitals, doctors and treatment
暮らし|Daily life|日常生活|sleep, waking, washing, cleaning and daily routines
道具|Tools|工具|tools, materials, implements, machines and everyday objects
通信|Technology|通訊科技|computers, electronics, telephone, media and communication devices
国と地域|Places|國家與地區|countries, geographic regions, towns and nationalities
様子|Qualities|狀態|qualities, comparisons, appearance, size, shape and conditions
つなぎ言葉|Connecting words|連接詞語|conjunctions, adverbs, expressions, degree and logical connections
""".strip()


def embed(texts):
    ort.disable_telemetry_events()
    tokenizer = Tokenizer.from_file(str(ROOT / "e5/tokenizer.json"))
    tokenizer.enable_truncation(max_length=96)
    tokenizer.enable_padding(pad_id=1, pad_token="<pad>")
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    session = ort.InferenceSession(str(ROOT / "e5/model.onnx"), options, providers=["CPUExecutionProvider"])
    inputs = {i.name for i in session.get_inputs()}
    vectors = []
    for start in range(0, len(texts), 24):
        batch = tokenizer.encode_batch(texts[start:start+24])
        mask = np.asarray([e.attention_mask for e in batch], dtype=np.int64)
        values = {"input_ids":np.asarray([e.ids for e in batch]), "attention_mask":mask}
        if "token_type_ids" in inputs:
            values["token_type_ids"] = np.zeros_like(mask)
        states = session.run(None,values)[0]
        means = (states * mask[:,:,None]).sum(1) / mask.sum(1)[:,None]
        vectors.extend(means / np.linalg.norm(means,axis=1,keepdims=True).clip(1e-12))
    return np.asarray(vectors,dtype=np.float32)


def fit(vectors):
    if len(vectors) < 4:
        # SVD also handles one gloss or a set of identical definitions.
        centered = vectors - vectors.mean(axis=0)
        u, singular, _ = np.linalg.svd(centered, full_matrices=False)
        coords = np.zeros((len(vectors), 2))
        axes = min(len(singular), 2)
        coords[:, :axes] = u[:, :axes] * singular[:axes]
        return coords + [7, 4.5]
    import umap
    coords = umap.UMAP(metric="cosine", n_neighbors=min(20,len(vectors)-1), min_dist=.16,
                        random_state=42, n_jobs=1).fit_transform(vectors)
    coords -= coords.mean(axis=0)
    _, _, axes = np.linalg.svd(coords,full_matrices=False)
    rotated = coords @ axes.T
    extent = np.ptp(rotated,axis=0).clip(1e-6)
    factor = min(12.8 / extent[0], 7.9 / extent[1])
    return (rotated - (rotated.max(axis=0)+rotated.min(axis=0))/2) * factor + [7,4.5]


def projection(texts, prompts, cache):
    key = lambda text: hashlib.sha256((MODEL+text).encode()).hexdigest()
    old = {}
    if cache.exists():
        with np.load(cache,allow_pickle=False) as saved:
            old = {k:(v,xy) for k,v,xy in zip(saved["keys"],saved["vectors"],saved["coords"])}
    keys = list(map(key,texts))
    missing = {k:text for k,text in zip(keys,texts) if k not in old}
    encoded = embed(list(missing.values()) + prompts)
    fresh = dict(zip(missing,encoded))
    vectors = np.asarray([old[k][0] if k in old else fresh[k] for k in keys])
    if not old:
        unique_coords = dict(zip(missing, fit(np.asarray(list(fresh.values())))))
        coords = np.asarray([unique_coords[k] for k in keys])
    else:
        # New meanings interpolate on the previously frozen semantic neighborhood.
        anchors = list(old.values())
        anchor_vecs, anchor_coords = map(np.asarray,zip(*anchors))
        coords = []
        for k,v in zip(keys,vectors):
            if k in old:
                coords.append(old[k][1])
            else:
                scores = anchor_vecs @ v
                near = np.argsort(scores)[-8:]
                weights = np.exp(40*(scores[near]-scores[near].max()))
                coords.append(np.average(anchor_coords[near],axis=0,weights=weights))
        coords = np.asarray(coords)
    label_scores = vectors @ encoded[-len(prompts):].T
    # Preserve absent IDs in the geometry cache so that reappearing words retain their position.
    old.update({k:(v,xy) for k,v,xy in zip(keys,vectors,coords)})
    cache_tmp = ROOT/f"geometry-{os.getpid()}.npz"
    np.savez_compressed(cache_tmp,keys=list(old),vectors=[v for v,xy in old.values()],coords=[xy for v,xy in old.values()])
    cache_tmp.chmod(0o600)
    cache_tmp.replace(cache)
    return coords, vectors, label_scores


def ranked_neighbors(vectors):
    # Bound the working matrix even when an import grows to many thousands.
    for start in range(0, len(vectors), 128):
        cosine = (vectors[start:start+128] @ vectors.T).clip(-1, 1)
        for offset, scores in enumerate(cosine):
            scores[start+offset] = -np.inf
            order = np.argsort(-scores, kind="stable")[:-1]
            yield order, 1 - scores[order]


def dated_neighbors(words, row, order, distances):
    # In distance order, a candidate can enter a displayed top eight only
    # if fewer than eight closer words were already visible on its first day.
    earliest, result = [], []
    for index, distance in zip(order, distances):
        day = max(words[row]["studied_on"], words[index]["studied_on"])
        if len(earliest) == 8 and earliest[-1] <= day:
            continue
        result.append({"id": words[index]["source_item_id"], "distance": round(float(distance),6)})
        insort(earliest, day)
        del earliest[8:]
    return result


def project_words(words, labels):
    texts = ["query: "+w["word"]+" ("+w["reading"]+") | "+w["en"] for w in words]
    prompts = ["query: "+ja+" | "+en+"; "+examples for ja,en,zh,examples in labels]
    coords, vectors, scores = projection(texts, prompts, ROOT/"bunpro-geometry.npz")
    topics = scores.argmax(axis=1)
    for row,(order,_) in enumerate(ranked_neighbors(vectors)):
        word = words[row]
        word["x"], word["y"] = map(float,coords[row])
        word["topic"] = labels[topics[row]][0]
        word["neighbors"] = [words[i]["source_item_id"] for i in order[:8]]

    dictionary = ROOT/"wordnet.zip"
    senses = EnglishSenses(dictionary) if dictionary.exists() else None
    glosses = [w["en"].strip() for w in words]
    meanings = ["query: "+(senses.expand(gloss) if senses else gloss) for gloss in glosses]
    cache = "bunpro-english-wordnet-3.0-v1.npz" if senses else "bunpro-meanings-v1.npz"
    meal_examples = "breakfast, lunch, dinner, snacks, meals, ingredients and things people eat"
    meaning_prompts = ["query: "+en+"; "+(meal_examples if en=="Food" else examples)
                       for _,en,_,examples in labels]
    positions, vectors, scores = projection(meanings, meaning_prompts, ROOT/cache)
    # Ward linkage on unit vectors uses squared Euclidean distance = 2 * cosine distance.
    topics = scores.argmax(axis=1)
    clusters = np.zeros(len(words), dtype=int)
    if len(words) > 1:
        count = min(len(set(meanings)), max(6,(len(words)+7)//8))
        clusters = cut_tree(linkage(vectors, method="ward"), n_clusters=count).ravel()
        for cluster in np.unique(clusters):
            members = clusters == cluster
            topics[members] = scores[members].mean(axis=0).argmax()
    for row,(order,distances) in enumerate(ranked_neighbors(vectors)):
        words[row]["semantic"] = {
            "x": float(positions[row,0]), "y": float(positions[row,1]), "topic": labels[topics[row]][0],
            "cluster": int(clusters[row]), "neighbors": dated_neighbors(words,row,order,distances),
        }


def main():
    words = json.loads((ROOT/"bunpro-source.json").read_text())["words"]
    labels = [line.split("|") for line in LABELS.splitlines()]
    if words:
        project_words(words, labels)
    gloss_file = ROOT/"bunpro-zh.json"
    glosses = json.loads(gloss_file.read_text()) if gloss_file.exists() else {}
    awaiting = 0
    for word in words:
        gloss = glosses.get(word["source_item_id"],{})
        if gloss.get("word")==word["word"] and gloss.get("en")==word["en"] and gloss.get("zh_Hant"):
            word["zh_Hant"] = gloss["zh_Hant"]
        else:
            awaiting += 1
    snapshot = {"version":1,"model":MODEL,"topics":[{"ja":j,"en":e,"zh":z} for j,e,z,_ in labels],
                "words":words}
    if awaiting:
        print(f"Geometry ready for {len(words)} words; {awaiting} Traditional Chinese glosses pending.")
        raise SystemExit(2)
    target = ROOT/f"bunpro-atlas-{os.getpid()}.tmp"
    target.write_text(json.dumps(snapshot,ensure_ascii=False,separators=(",",":")))
    target.chmod(0o600)
    target.replace(ROOT/"bunpro-atlas.json")
    print(f"Published {len(words)} bilingual entries to the local atlas snapshot.")


if __name__ == "__main__":
    main()
