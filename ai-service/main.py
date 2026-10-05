import os
import json
import requests
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="NextBracket AI Service", version="1.0.0")

# Initialize Groq details
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
AI_PRIMARY_PROVIDER = os.getenv("AI_PRIMARY_PROVIDER", "groq").lower()

if not GROQ_API_KEY and not GEMINI_API_KEY:
    print("WARNING: No AI provider key found. Responses will be mocked.")

# --- DTOs ---

class QuestionRequest(BaseModel):
    topic_name: str
    difficulty: str
    count: int = 5


class AssessmentQuestionSpec(BaseModel):
    question_number: int
    topic_id: str
    skill: str
    difficulty: int
    concept: str


class AssessmentRequest(BaseModel):
    goal: str
    questions: List[AssessmentQuestionSpec]

class RemediationRequest(BaseModel):
    topic_name: str
    weak_areas: List[str]
    learning_style: Optional[str] = "visual"

class ProjectEvaluationRequest(BaseModel):
    project_title: str
    repo_url: Optional[str]
    code_snippets: Optional[List[str]]
    student_notes: Optional[str]

# --- Helpers ---

def call_groq_api(system_prompt: str, user_prompt: str, response_format_json: bool = False):
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": "openai/gpt-oss-120b",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "temperature": 0.1
    }
    
    if response_format_json:
        payload["response_format"] = {"type": "json_object"}
        
    try:
        response = requests.post(GROQ_API_URL, headers=headers, json=payload, timeout=20)
        if not response.ok:
            print("Groq Error Response:", response.text)
        response.raise_for_status()
        data = response.json()
        content = data["choices"][0]["message"]["content"]
        return content
    except Exception as e:
        print(f"Groq API error: {str(e)}")
        raise e


def call_gemini_api(system_prompt: str, user_prompt: str):
    if not GEMINI_API_KEY:
        return None
    response = requests.post(
        GEMINI_API_URL,
        params={"key": GEMINI_API_KEY},
        json={"system_instruction": {"parts": [{"text": system_prompt}]},
              "contents": [{"parts": [{"text": user_prompt}]}],
              "generationConfig": {"responseMimeType": "application/json"}},
        timeout=20,
    )
    response.raise_for_status()
    data = response.json()
    return data["candidates"][0]["content"]["parts"][0]["text"]


def call_ai(system_prompt: str, user_prompt: str, response_format_json: bool = False):
    providers = ["groq", "gemini"] if AI_PRIMARY_PROVIDER == "groq" else ["gemini", "groq"]
    errors = []
    for provider in providers:
        try:
            content = (call_groq_api(system_prompt, user_prompt, response_format_json)
                       if provider == "groq" else call_gemini_api(system_prompt, user_prompt))
            if content:
                return content
        except Exception as error:
            print(f"{provider} provider failed: {error}")
            errors.append(f"{provider}: {error}")
    if errors:
        raise RuntimeError("; ".join(errors))
    return None

# --- Endpoints ---

@app.get("/health")
def health_check():
    return {"status": "ok", "ai_enabled": bool(GROQ_API_KEY or GEMINI_API_KEY),
            "primary_provider": AI_PRIMARY_PROVIDER}

@app.post("/v1/generate/questions")
def generate_questions(req: QuestionRequest):
    system_prompt = "You are an expert technical instructor. Generate a JSON object containing a 'questions' array. Each question must have 'question_text' (string), 'options' (array of exactly 4 strings), 'correct_option_index' (integer 0-3), and 'explanation' (string)."
    user_prompt = f"Generate {req.count} multiple-choice questions about {req.topic_name} at a {req.difficulty} difficulty level. Ensure valid JSON output."
    
    if GROQ_API_KEY or GEMINI_API_KEY:
        try:
            content = call_ai(system_prompt, user_prompt, response_format_json=True)
            return json.loads(content)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to generate questions: {str(e)}")
            
    # Fallback mock
    return {
        "questions": [
            {
                "question_text": f"What is a core concept of {req.topic_name}?",
                "options": ["Option A", "Option B", "Option C", "Option D"],
                "correct_option_index": 0,
                "explanation": f"This is a mocked explanation for {req.topic_name}."
            }
        ]
    }


@app.post("/v1/generate/assessment")
def generate_assessment(req: AssessmentRequest):
    specs = "\n".join(
        f"{s.question_number}. topic_id={s.topic_id}; skill={s.skill}; "
        f"difficulty={s.difficulty}; concept={s.concept}"
        for s in req.questions
    )
    system_prompt = (
        "You generate reviewed-quality diagnostic MCQs. Return ONLY a JSON object "
        "with a questions array. Each item must contain question_number, topic_id, "
        "question_text, options (object with exactly A, B, C, D string values), "
        "correct_option (exactly one of A/B/C/D), and difficulty (1-5). "
        "Do not include explanations or markdown. Keep every question technically "
        "correct, unambiguous, and matched to its specified skill and concept."
    )
    user_prompt = f"Goal: {req.goal}\nBlueprint:\n{specs}"
    if not (GROQ_API_KEY or GEMINI_API_KEY):
        raise HTTPException(status_code=503, detail="No AI provider is configured")
    last_error = "AI response has no questions array"
    for attempt in range(3):
        try:
            content = call_ai(system_prompt, user_prompt, response_format_json=True)
            result = json.loads(content)
            if not isinstance(result.get("questions"), list):
                raise ValueError("AI response has no questions array")
            if len(result["questions"]) != len(req.questions):
                last_error = f"AI returned {len(result['questions'])} questions; expected {len(req.questions)}"
                continue
            return result
        except Exception as e:
            last_error = str(e)
    raise HTTPException(status_code=502, detail=f"Assessment generation failed after retries: {last_error}")

@app.post("/v1/generate/remediation")
def generate_remediation(req: RemediationRequest):
    system_prompt = "You are a helpful teaching assistant creating personalized study plans."
    user_prompt = f"Create a short, personalized remediation plan for a student learning {req.topic_name}. They struggled with {', '.join(req.weak_areas)}. Their preferred learning style is {req.learning_style}. Format as plain text or markdown."
    
    if GROQ_API_KEY or GEMINI_API_KEY:
        try:
            content = call_ai(system_prompt, user_prompt, response_format_json=False)
            return {"remediation_plan": content}
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    return {
        "remediation_plan": f"Mock remediation for {req.topic_name}. Focus on: {', '.join(req.weak_areas)}."
    }

@app.post("/v1/evaluate/project")
def evaluate_project(req: ProjectEvaluationRequest):
    system_prompt = "You are an expert code reviewer. Return a JSON object with 'status' (either 'PASSED' or 'FAILED'), 'feedback' (string with detailed constructive feedback), and 'score_out_of_10' (integer)."
    code_context = "\n".join(req.code_snippets) if req.code_snippets else "No code provided."
    user_prompt = f"Evaluate the project '{req.project_title}'. Student notes: '{req.student_notes}'. Code snippets:\n{code_context}"
    
    if GROQ_API_KEY or GEMINI_API_KEY:
        try:
            content = call_ai(system_prompt, user_prompt, response_format_json=True)
            return json.loads(content)
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    return {
        "status": "PASSED",
        "feedback": "Mock feedback: The project looks good.",
        "score_out_of_10": 8
    }

class TopicInfo(BaseModel):
    name: str
    estimated_hours: float
    user_score: Optional[float] = None  # None if not tested in diagnostic

class RoadmapPersonalizationRequest(BaseModel):
    goal_name: str
    user_level: str          # BEGINNER / INTERMEDIATE / ADVANCED
    overall_score: float
    topics: List[TopicInfo]
    minutes_per_day: int
    days_per_week: int

@app.post("/v1/generate/roadmap")
def generate_personalized_roadmap(req: RoadmapPersonalizationRequest):
    weekly_hours = (req.minutes_per_day * req.days_per_week) / 60

    topics_str = "\n".join([
        f"- {t.name}: estimated {t.estimated_hours}h, "
        + (f"user scored {t.user_score:.0f}%" if t.user_score is not None else "not tested (assume needs full effort)")
        for t in req.topics
    ])

    system_prompt = (
        "You are an expert learning coach. Analyze the user diagnostic results and return ONLY a JSON object with these exact fields:\n"
        '{"analysis": "2-3 sentence personal analysis","strengths": ["topic"],"focus_areas": ["topic"],'
        '"weekly_plan": "1-2 sentence study approach suggestion",'
        '"topic_adjustments": [{"name": "exact topic name","adjusted_hours": <number>,"priority": "critical|normal|fast_track","reason": "short reason"}]}\n'
        "Rules: fast_track if score>=75% (reduce hours 40%), critical if score<50% or not tested (increase 30%), normal otherwise. Include every topic."
    )

    user_prompt = (
        f"Goal: {req.goal_name}\n"
        f"Overall score: {req.overall_score:.0f}%, Level: {req.user_level}\n"
        f"Study: {req.minutes_per_day}min/day, {req.days_per_week}days/week ({weekly_hours:.1f}hrs/week)\n\n"
        f"Topics:\n{topics_str}"
    )

    if GROQ_API_KEY or GEMINI_API_KEY:
        try:
            content = call_ai(system_prompt, user_prompt, response_format_json=True)
            return json.loads(content)
        except Exception as e:
            print(f"Roadmap AI error: {str(e)}")

    # Fallback mock
    return {
        "analysis": f"Based on your {req.overall_score:.0f}% diagnostic score at {req.user_level} level for {req.goal_name}, focus on weak areas first.",
        "strengths": [t.name for t in req.topics if t.user_score and t.user_score >= 75],
        "focus_areas": [t.name for t in req.topics if not t.user_score or t.user_score < 50],
        "weekly_plan": f"With {req.minutes_per_day}min/day and {req.days_per_week} days/week, aim to complete one topic every 1-2 weeks.",
        "topic_adjustments": [
            {
                "name": t.name,
                "adjusted_hours": round(t.estimated_hours * (0.6 if (t.user_score or 0) >= 75 else 1.3 if (t.user_score or 0) < 50 else 1.0), 1),
                "priority": "fast_track" if (t.user_score or 0) >= 75 else "critical" if (t.user_score or 0) < 50 else "normal",
                "reason": "Based on diagnostic score"
            }
            for t in req.topics
        ]
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
