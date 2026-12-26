from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Department, PolicyChunk, PolicyDocument, User
from app.schemas import (
    GrievanceClassificationRequest,
    GrievanceClassificationResponse,
    PolicyDocumentCreate,
    PolicyDocumentListItem,
    PolicyDocumentResponse,
    GrievanceResolutionSuggestion
)
from app.dependencies import get_current_user, require_role
from app.services.ai_classifier import classify_grievance_with_ai
from app.services.document_parser import (
    DocumentExtractionError,
    MAX_UPLOAD_BYTES,
    sanitize_title_from_filename,
    validate_and_extract_text,
)
from app.services.rag_service import ingest_policy_document, generate_resolution_recommendation

router = APIRouter(
    prefix="/ai",
    tags=["AI Engine"]
)

@router.post(
    "/classify",
    response_model=GrievanceClassificationResponse,
    status_code=status.HTTP_200_OK,
    summary="AI-assisted grievance classification and priority detection"
)
def classify_complaint(
    request: GrievanceClassificationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Receives a student's grievance text and uses Groq LPU (Qwen/Llama)
    to automatically determine:
    - Department ID & Name
    - Category ID & Name
    - Priority (Low, Medium, High, Urgent)
    - Confidence score and reasoning
    """
    if len(request.complaint_text.strip()) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Complaint text must be at least 10 characters long for AI classification ❌"
        )

    try:
        classification = classify_grievance_with_ai(
            complaint_text=request.complaint_text,
            db=db
        )
        return classification
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"AI Classification service failed: {str(e)} ❌"
        )



@router.get(
    "/policies",
    response_model=List[PolicyDocumentListItem],
    status_code=status.HTTP_200_OK,
    summary="List all ingested institutional policy documents",
    dependencies=[Depends(require_role("admin"))]
)
def list_policy_documents(db: Session = Depends(get_db)):
    rows = (
        db.query(
            PolicyDocument.id,
            PolicyDocument.title,
            PolicyDocument.department_id,
            Department.name.label("department_name"),
            PolicyDocument.uploaded_by,
            User.name.label("uploader_name"),
            func.count(PolicyChunk.id).label("chunk_count"),
            PolicyDocument.created_at,
        )
        .outerjoin(Department, PolicyDocument.department_id == Department.id)
        .outerjoin(User, PolicyDocument.uploaded_by == User.id)
        .outerjoin(PolicyChunk, PolicyChunk.document_id == PolicyDocument.id)
        .group_by(
            PolicyDocument.id,
            Department.name,
            User.name,
        )
        .order_by(PolicyDocument.created_at.desc())
        .all()
    )

    return [
        PolicyDocumentListItem(
            id=row.id,
            title=row.title,
            department_id=row.department_id,
            department_name=row.department_name,
            uploaded_by=row.uploaded_by,
            uploader_name=row.uploader_name,
            chunk_count=row.chunk_count or 0,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.post(
    "/policies/upload",
    response_model=PolicyDocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a PDF or DOCX policy document and vectorize it into the knowledge base",
    dependencies=[Depends(require_role("admin"))]
)
async def upload_policy_file(
    file: UploadFile = File(...),
    title: Optional[str] = Form(None),
    department_id: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if department_id is not None:
        dept = db.query(Department).filter(Department.id == department_id).first()
        if not dept:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected department was not found."
            )

    file_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    await file.close()

    try:
        extracted_text, _ = validate_and_extract_text(
            filename=file.filename or "",
            content_type=file.content_type,
            file_bytes=file_bytes,
        )
    except DocumentExtractionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc)
        )

    doc_title = (title or "").strip() or sanitize_title_from_filename(file.filename or "")

    try:
        doc = ingest_policy_document(
            title=doc_title,
            content=extracted_text,
            department_id=department_id,
            uploaded_by=current_user.id,
            db=db,
        )
        return doc
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to ingest uploaded policy document."
        )


@router.delete(
    "/policies/{policy_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a policy document and all its vector chunks",
    dependencies=[Depends(require_role("admin"))]
)
def delete_policy_document(policy_id: int, db: Session = Depends(get_db)):
    doc = db.query(PolicyDocument).filter(PolicyDocument.id == policy_id).first()
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Policy document not found."
        )

    try:
        db.delete(doc)
        db.commit()
        return {"message": "Policy document deleted successfully."}
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete policy document."
        )


# =========================================================================
# RAG KNOWLEDGE BASE: INGEST POLICY DOCUMENT (Admin only)
# =========================================================================
@router.post(
    "/policies",
    response_model=PolicyDocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload & vectorize an institutional policy document into knowledge base",
    dependencies=[Depends(require_role("admin"))]
)
def upload_policy_document(
    policy: PolicyDocumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if len(policy.content.strip()) < 50:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Policy document content must be at least 50 characters long ❌"
        )

    try:
        doc = ingest_policy_document(
            title=policy.title,
            content=policy.content,
            department_id=policy.department_id,
            uploaded_by=current_user.id,
            db=db
        )
        return doc
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to ingest policy document: {str(e)} ❌"
        )


# =========================================================================
# RAG RESOLUTION ADVISOR: GENERATE RESOLUTION (Staff & Admin only)
# =========================================================================
@router.post(
    "/suggest-resolution/{grievance_id}",
    response_model=GrievanceResolutionSuggestion,
    status_code=status.HTTP_200_OK,
    summary="RAG-assisted policy-grounded resolution recommendation for staff"
)
def get_resolution_suggestion(
    grievance_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role not in ["staff", "admin"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only staff and admin can request AI resolution recommendations ❌"
        )

    try:
        suggestion = generate_resolution_recommendation(
            grievance_id=grievance_id,
            db=db
        )
        return suggestion
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(ve)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate resolution recommendation: {str(e)} ❌"
        )