import boto3
import json
import os
 
# Create the Bedrock client
bedrock = boto3.client("bedrock-runtime", region_name="us-east-1")
 
def get_claude_sonnet_llm(prompt: str) -> str:
    """
    Call Claude model via AWS Bedrock using the Messages API.
    Falls back to Amazon Titan if Claude is not available.
    """
    # Try Claude Instant first (available in your account)
    try:
        # Use Messages API format for Claude
        body = {
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": 1024,
            "temperature": 0.5,
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ]
        }
        
        # Use Claude Instant model ID that you have access to
        model_id = "anthropic.claude-instant-v1"
        
        print(f"[Bedrock] Calling Claude Instant with model: {model_id}")
        
        response = bedrock.invoke_model(
            modelId=model_id,
            body=json.dumps(body),
            contentType="application/json",
            accept="application/json"
        )
        
        result = json.loads(response['body'].read())
        claude_response = result['content'][0]['text']
        print(f"[Bedrock] Claude Instant response received: {claude_response[:100]}...")
        return claude_response
        
    except Exception as claude_error:
        print(f"[Bedrock] Claude not available, falling back to Titan: {claude_error}")
        
        # Fallback to Amazon Titan Text Large
        try:
            titan_body = {
                "inputText": prompt,
                "textGenerationConfig": {
                    "maxTokenCount": 1024,
                    "temperature": 0.5,
                    "topP": 0.9
                }
            }
            
            titan_model_id = "amazon.titan-tg1-large"
            
            response = bedrock.invoke_model(
                modelId=titan_model_id,
                body=json.dumps(titan_body),
                contentType="application/json",
                accept="application/json"
            )
            
            result = json.loads(response['body'].read())
            return result['results'][0]['outputText']
            
        except Exception as titan_error:
            print(f"[Bedrock] Both Claude and Titan failed: {titan_error}")
            raise Exception(f"All Bedrock models failed: Claude={claude_error}, Titan={titan_error}")