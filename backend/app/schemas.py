
from asyncio import PriorityQueue
from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr
from uuid import UUID
from typing import Optional , Literal , List

# USER TABLE
class UserCreate(BaseModel):
    name : str
    email : EmailStr
    password : str
    role : str
    department_id: Optional[int] = None

class UserUpdate(BaseModel):
    name : str 
    email : str 
    role : str
    department_id: Optional[int] = None

class UserResponse(BaseModel):
    id : int
    name : str 
    email : str
    role : str
    department_id: Optional[int] = None
    created_at : datetime
    updated_at : datetime

    class Config :
            from_attributes = True



# DEPARTMENTS TABLE

class DepartmentCreate(BaseModel):
    name: str
    description: Optional[str] = None


class DepartmentUpdate(BaseModel):
    name: str
    description: Optional[str] = None


class DepartmentResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


    

# CATEGORIES TABLE
class CategoryCreate(BaseModel):
    name : str 
    description : Optional[str] = None

class CategoryUpdate(BaseModel):
    name : str 
    description : Optional[str] = None

class CategoryResponse(BaseModel):
    id : int 
    name : str 
    description : Optional[str] = None
    created_at : datetime
    updated_at : datetime


    class Config :
        from_attributes = True




# GRIEVANCES TABLE
class GrievanceCreate(BaseModel):
    complaint : str 
    priority : Optional[str] = None
    category_id : Optional[int] = None
    department_id: Optional[int] = None

class GrievanceUpdate(BaseModel):
    complaint : str 
    priority : str 
    status : str 
    category_id : Optional[int] = None
    department_id: Optional[int] = None

class GrievanceResponse(BaseModel):
    id : int
    submitted_by : int
    complaint : str
    priority : str
    status : str
    category_id : Optional[int] = None
    created_at : datetime
    updated_at : datetime
    department_id: Optional[int] = None

    class Config :
        from_attributes = True




# GRIEVANCE_UPDATE TABLE
class GrievanceUpdateCreate(BaseModel):
    grievance_id : int
    status : str
    note : Optional[str] = None


class GrievanceUpdateResponse(BaseModel):
    id : int 
    grievance_id : int
    updated_by : int
    status : str
    note : Optional[str] = None
    created_at : datetime

    model_config = ConfigDict(from_attributes=True)


class GrievanceClassificationRequest(BaseModel):
    complaint_text : str 

class GrievanceClassificationResponse(BaseModel):
    department_id : Optional[int] = None
    department_name : Optional[str] = None
    category_id : Optional[int] = None
    category_name : Optional[str] = None
    priority : Literal["Low","Medium","High","Urgent"]
    confidence_score : float
    reasoning : str 
    suggested_title : str 

# ==========================================
# RAG KNOWLEDGE BASE & RESOLUTION SCHEMAS
# ==========================================

class PolicyDocumentCreate(BaseModel):
    title: str
    content: str
    department_id: Optional[int] = None

class PolicyDocumentResponse(BaseModel):
    id: int
    title: str
    department_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

class PolicyDocumentListItem(BaseModel):
    id: int
    title: str
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    uploaded_by: Optional[int] = None
    uploader_name: Optional[str] = None
    chunk_count: int = 0
    created_at: datetime

class RetrievedPolicyContext(BaseModel):
    document_title: str
    content: str
    similarity_score: float

class GrievanceResolutionSuggestion(BaseModel):
    grievance_id: int
    complaint_summary: str
    recommended_action: str
    relevant_policy_citations: List[str]
    retrieved_contexts: List[RetrievedPolicyContext]
    confidence_assessment: str