"""
Base Tool class for the ECO-route-AI system.
All specific tools should inherit from this class.
"""

from typing import Dict, Any

class Tool:
    """
    Base Tool class that defines the interface for all tools.
    """
    name: str
    description: str
 
    def __init__(self, name: str, description: str):
        """
        Initialize a new tool with a name and description.
        
        Args:
            name: The name of the tool
            description: A description of what the tool does
        """
        self.name = name
        self.description = description
    
    def run(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Execute the tool's functionality.
        
        Args:
            input_data: Dictionary containing input parameters
            
        Returns:
            Dictionary containing the tool's output
            
        Raises:
            NotImplementedError: If subclass doesn't implement this method
        """
        raise NotImplementedError("Tool must implement the run method.")