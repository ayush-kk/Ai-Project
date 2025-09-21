from backend.core.bedrock_llm import get_claude_sonnet_llm

class ClaudeStrandsLLM:
    def invoke(self, prompt: str) -> str:
        return get_claude_sonnet_llm(prompt)

claude_llm = ClaudeStrandsLLM()

def get_claude_sonnet_llm(prompt=None):
    """
    Returns the Claude Sonnet LLM instance or invokes it with a prompt
    """
    if prompt:
        return claude_llm.invoke(prompt)
    return claude_llm

# Agent initialization moved to a function to avoid circular imports
def get_agents():
    # Import agents here to avoid circular imports
    from backend.agents.scenario_agent import ScenarioSimulationAgent
    from backend.agents.discount_agent import DiscountAgent
    from backend.agents.decision_agent import DecisionAgent
    from backend.agents.communication_agent import CommunicationAgent
    
    # Initialize each agent
    scenario_agent = ScenarioSimulationAgent()
    discount_agent = DiscountAgent()
    decision_agent = DecisionAgent()
    communication_agent = CommunicationAgent()

    # Store agents in a list for access in main.py
    agent_executor = [
        scenario_agent,
        discount_agent,
        decision_agent,
        communication_agent
    ]
    
    return agent_executor