from fastapi import FastAPI
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import re

app = FastAPI(title="AI Job Hunt Agent ML Service", version="1.0.0")
SKILL_VOCAB = [
 "python","java","javascript","typescript","c++","sql","nosql","mongodb","postgresql","mysql","excel","power bi","tableau","statistics","pandas","numpy","scikit-learn","machine learning","deep learning","nlp","computer vision","tensorflow","pytorch","react","next.js","node.js","express","rest api","fastapi","django","flask","html","css","tailwind css","git","github","docker","kubernetes","aws","azure","gcp","cloud networking","networking","tcp/ip","dns","linux","cybersecurity","data analysis","data visualization","communication","problem solving","agile","testing","unit testing","data structures","algorithms","figma","ui/ux","powerpoint","prompt engineering","langchain","langgraph","vector database","embeddings","playwright","web scraping"
]
ALIASES = {"sklearn":"scikit-learn","scikit learn":"scikit-learn","js":"javascript","node":"node.js","mongo":"mongodb","powerbi":"power bi","restful api":"rest api","ml":"machine learning","nlp":"nlp","c plus plus":"c++"}
class AnalyzeRequest(BaseModel):
 resume_text: str = Field(default="", max_length=50000)
 profile_skills: list[str] = []
 target_role: str = ""
 job_title: str
 job_description: str = Field(default="", max_length=30000)
 job_skills: list[str] = []

def normalize(s: str) -> str:
 s = s.lower().strip()
 return ALIASES.get(s, s)
def find_skills(text: str) -> set[str]:
 t = re.sub(r"\s+", " ", text.lower())
 found = set()
 for skill in SKILL_VOCAB:
  pattern = r"(?<![a-z0-9+#.])" + re.escape(skill.lower()) + r"(?![a-z0-9+#.])"
  if re.search(pattern, t): found.add(normalize(skill))
 return found
@app.get("/health")
def health(): return {"ok": True, "model": "TF-IDF + cosine similarity", "skills_in_vocabulary": len(SKILL_VOCAB)}
@app.post("/analyze")
def analyze(req: AnalyzeRequest):
 resume = req.resume_text or ""
 candidate_skills = {normalize(s) for s in req.profile_skills if s.strip()} | find_skills(resume)
 job_text = f"{req.job_title}. {req.job_description}. Required skills: {' '.join(req.job_skills)}"
 required_skills = {normalize(s) for s in req.job_skills if s.strip()} | find_skills(job_text)
 # TF-IDF is trained on the two texts for each comparison; cosine similarity is a real, reproducible text similarity baseline.
 docs = [resume or " ".join(sorted(candidate_skills)) or req.target_role or "candidate", job_text]
 vectorizer = TfidfVectorizer(ngram_range=(1,2), stop_words="english", sublinear_tf=True)
 try:
  matrix = vectorizer.fit_transform(docs)
  semantic = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
 except ValueError: semantic = 0.0
 matched = sorted(candidate_skills & required_skills)
 missing = sorted(required_skills - candidate_skills)
 # Skill overlap is blended with textual similarity; score is a fit heuristic, not a hiring probability.
 overlap = len(matched) / max(len(required_skills), 1)
 score = round(max(0, min(100, 100 * (0.65 * overlap + 0.35 * semantic))))
 if not required_skills: score = round(semantic * 100)
 return {"match_score": score, "text_similarity": round(semantic, 4), "skill_coverage": round(overlap, 4), "candidate_skills": sorted(candidate_skills), "required_skills": sorted(required_skills), "matched_skills": matched, "missing_skills": missing, "explanation": f"Fit score blends {overlap:.0%} detected required-skill coverage with TF-IDF text similarity ({semantic:.0%}). This is a heuristic, not a hiring probability.", "suggestions": [f"Add a truthful example demonstrating {s}." for s in missing[:5]]}
